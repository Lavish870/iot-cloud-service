import gc
import os
import time
import ujson


# =====================================================
# CURA OTA RUNTIME CONFIGURATION
# =====================================================

DEVICE_ID = "esp8266-001"

STATUS_TOPIC = (
    "cura/devices/" + DEVICE_ID + "/ota/status"
).encode()

STATE_FILE = ".cura_ota_state"
MANIFEST_FILE = ".cura_ota_manifest.json"

TRANSFER_FILE = ".cura_ota_transfer.json"
VERIFIED_FILE = ".cura_ota_verified.json"

TEMP_FILE = "main.py.ota.tmp"
STAGED_FILE = "main.py.ota"

REPORT_FILE = ".cura_ota_report.json"
FAILURE_REPORT_FILE = ".cura_ota_failure.json"

BACKUP_FILE = "main.py.bak"

REPORT_RETRY_INTERVAL_MS = 30000

_last_report_attempt = None
_ota_engine = None


# =====================================================
# FILE HELPERS
# =====================================================

def file_exists(filename):
    try:
        return filename in os.listdir()
    except Exception:
        return False


def remove_file(filename):
    try:
        os.remove(filename)
        return True
    except Exception:
        return False


def read_text(filename):
    if not file_exists(filename):
        return None

    try:
        with open(filename, "r") as file:
            return file.read().strip()
    except Exception:
        return None


def read_json(filename):
    if not file_exists(filename):
        return None

    try:
        with open(filename, "r") as file:
            value = ujson.loads(file.read())

        if isinstance(value, dict):
            return value

    except Exception:
        pass

    return None


def write_json(filename, value):
    temporary = filename + ".tmp"

    remove_file(temporary)

    with open(temporary, "w") as file:
        file.write(ujson.dumps(value))
        file.flush()

    sync = getattr(os, "sync", None)

    if sync:
        sync()

    remove_file(filename)

    os.rename(
        temporary,
        filename
    )

    if sync:
        sync()


# =====================================================
# LAZY OTA ENGINE
# =====================================================

def get_engine():
    global _ota_engine

    if _ota_engine is None:
        gc.collect()

        print("[OTA] Loading OTA engine...")

        import ota

        _ota_engine = ota

        gc.collect()

        print("[OTA] Engine loaded.")
        print("[MEMORY] Free heap:", gc.mem_free())

    return _ota_engine


# =====================================================
# STATUS PUBLISHER
# =====================================================

def publish_status(client, payload):
    message = ujson.dumps(payload).encode()

    client.publish(
        STATUS_TOPIC,
        message,
        qos=1,
    )


# =====================================================
# DEVICE STATUS
# =====================================================

def get_device_status():
    state = read_text(STATE_FILE)

    manifest = read_json(MANIFEST_FILE)
    verified = read_json(VERIFIED_FILE)
    transfer = read_json(TRANSFER_FILE)

    ota_status = "idle"

    if state == "trial":
        ota_status = "trial"

    elif state == "confirmed":
        ota_status = "confirmed"

    elif state == "installing":
        ota_status = "installing"

    elif state == "pending":
        ota_status = "rebooting"

    elif verified:
        ota_status = "verified"

    elif transfer:
        ota_status = "downloading"

    payload = {
        "status": "device_ready",
        "otaStatus": ota_status,
    }

    if isinstance(manifest, dict):
        if manifest.get("version"):
            payload["version"] = manifest["version"]

        if manifest.get("sha256"):
            payload["sha256"] = manifest["sha256"]

    if isinstance(verified, dict):
        payload["version"] = verified.get(
            "version",
            payload.get("version")
        )

        payload["sha256"] = verified.get(
            "sha256",
            payload.get("sha256")
        )

    if isinstance(transfer, dict):
        payload["nextChunk"] = transfer.get(
            "next_chunk",
            0
        )

        payload["version"] = transfer.get(
            "version",
            payload.get("version")
        )

    return payload


# =====================================================
# PERSISTENT FAILURE REPORT
# =====================================================

def save_failure_report(deployment_id, version, message):
    if not deployment_id:
        return

    if file_exists(FAILURE_REPORT_FILE):
        return

    report = {
        "deploymentId": deployment_id,
        "version": version or "unknown",
        "message": str(message)[:240],
    }

    try:
        write_json(
            FAILURE_REPORT_FILE,
            report
        )

        print("[OTA] Failure report saved.")

    except Exception as error:
        print("[OTA] Could not save failure report:", error)


# =====================================================
# PENDING REPORT RETRIES
# =====================================================

def retry_pending_report(client, force=False):
    global _last_report_attempt

    success_report = read_json(REPORT_FILE)
    failure_report = read_json(FAILURE_REPORT_FILE)

    if not success_report and not failure_report:
        return False

    now = time.ticks_ms()

    if _last_report_attempt is not None and not force:
        elapsed = time.ticks_diff(
            now,
            _last_report_attempt
        )

        if elapsed < REPORT_RETRY_INTERVAL_MS:
            return False

    _last_report_attempt = now

    if success_report:
        payload = {
            "status": "succeeded",
            "deploymentId": success_report.get("deploymentId"),
            "version": success_report.get("version"),
            "sha256": success_report.get("sha256"),
        }

    else:
        payload = {
            "status": "failed",
            "deploymentId": failure_report.get("deploymentId"),
            "version": failure_report.get("version"),
            "message": failure_report.get("message", "OTA failed"),
        }

    try:
        publish_status(client, payload)

        print(
            "[OTA] Report published:",
            payload["status"]
        )

        return True

    except Exception as error:
        print("[OTA] Report publish failed:", error)
        return False


# =====================================================
# TRIAL BOOT HEALTH CONFIRMATION
# =====================================================

def after_telemetry(client):
    state = read_text(STATE_FILE)

    if state != "trial":
        return None

    try:
        engine = get_engine()

        # This runs only after successful sensor telemetry.
        report = engine.confirm_update()

        if report:
            print("[OTA] Trial firmware confirmed.")

        gc.collect()

        return report

    except Exception as error:
        print("[OTA] Trial confirmation failed:", error)
        raise


# =====================================================
# FAILED TRANSFER CLEANUP
# =====================================================

def cleanup_failed_deployment(engine, deployment_id):
    state = read_text(STATE_FILE)

    # Do not interfere with installation or rollback.
    if state in (
        "installing",
        "pending",
        "trial",
        "confirmed",
    ):
        print("[OTA] Cleanup postponed: installation state active.")
        return False

    transfer = read_json(TRANSFER_FILE)
    verified = read_json(VERIFIED_FILE)

    transfer_id = None
    verified_id = None

    if isinstance(transfer, dict):
        transfer_id = transfer.get("deployment_id")

    if isinstance(verified, dict):
        verified_id = verified.get("deploymentId")

    if (
        transfer_id is not None
        and transfer_id != deployment_id
    ):
        print("[OTA] Cleanup skipped: another transfer exists.")
        return False

    if (
        verified_id is not None
        and verified_id != deployment_id
    ):
        print("[OTA] Cleanup skipped: another verified update exists.")
        return False

    # Restore the active transfer from disk after reboot,
    # so abort_update() can correctly close its file handle.
    if transfer_id == deployment_id:
        engine.recover_transfer()

        engine.abort_update()

    # A verified deployment has no active transfer handle.
    # Remove only files belonging to the matching deployment.
    if verified_id == deployment_id:
        remove_file(STAGED_FILE)
        remove_file(VERIFIED_FILE)

    if transfer_id == deployment_id:
        remove_file(TEMP_FILE)
        remove_file(TRANSFER_FILE)

    gc.collect()

    print("[OTA] Failed deployment cleanup completed.")
    return True


# =====================================================
# OTA INSTALLATION ERROR RECOVERY
# =====================================================

def recover_interrupted_installation(error):
    state = read_text(STATE_FILE)

    has_backup = file_exists(BACKUP_FILE)

    if state not in ("installing", "pending") and not has_backup:
        return False

    print("[OTA] Installation was interrupted:", error)
    print("[OTA] Restarting for bootloader recovery...")

    gc.collect()

    import machine

    time.sleep_ms(300)
    machine.reset()

    return True


# =====================================================
# OTA COMMAND HANDLER
# =====================================================

def handle_command(client, command):
    command_type = command.get("type")

    deployment_id = command.get("deploymentId")
    version = command.get("version")

    print("[OTA] Command received:", command_type)

    # -------------------------------------------------
    # DEVICE STATUS REQUEST
    # -------------------------------------------------

    if command_type == "ota_status_request":
        try:
            publish_status(
                client,
                get_device_status()
            )

            return True

        except Exception as error:
            print("[OTA] Status request failed:", error)
            return False

    # -------------------------------------------------
    # PROCESS OTA OPERATIONS
    # -------------------------------------------------

    try:
        engine = get_engine()

        # ---------------------------------------------
        # START UPDATE
        # ---------------------------------------------

        if command_type == "ota_start":

            engine.start_update(command)

            publish_status(
                client,
                {
                    "status": "ready_for_chunks",
                    "deploymentId": deployment_id,
                }
            )

            print("[OTA] Ready to receive firmware chunks.")

        # ---------------------------------------------
        # RECEIVE CHUNK
        # ---------------------------------------------

        elif command_type == "ota_chunk":

            index = command.get("index")
            encoded_data = command.get("data")

            engine.write_chunk(
                index,
                encoded_data,
                deployment_id,
            )

            publish_status(
                client,
                {
                    "status": "chunk_received",
                    "deploymentId": deployment_id,
                    "chunkIndex": index,
                }
            )

        # ---------------------------------------------
        # VERIFY FIRMWARE
        # ---------------------------------------------

        elif command_type == "ota_verify":

            engine.verify_update(deployment_id)

            verified = engine.get_verified_deployment()

            if not verified:
                raise ValueError(
                    "Verified deployment metadata is missing."
                )

            publish_status(
                client,
                {
                    "status": "verified",
                    "deploymentId": verified.get("deploymentId"),
                    "version": verified.get("version"),
                    "sha256": verified.get("sha256"),
                }
            )

            print("[OTA] Firmware verification successful.")

        # ---------------------------------------------
        # INSTALL FIRMWARE
        # ---------------------------------------------

        elif command_type == "ota_install":

            engine.install_verified(
                deployment_id
            )

            # Reboot status is best effort. Installation
            # must still proceed if this publish fails.
            try:
                publish_status(
                    client,
                    {
                        "status": "rebooting",
                        "deploymentId": deployment_id,
                    }
                )

            except Exception as error:
                print("[OTA] Reboot status publish failed:", error)

            print("[OTA] Restarting device...")

            gc.collect()

            import machine

            time.sleep_ms(500)
            machine.reset()

        # ---------------------------------------------
        # SUCCESS ACKNOWLEDGEMENT
        # ---------------------------------------------

        elif command_type == "ota_ack":

            acknowledged = engine.acknowledge_report(
                deployment_id
            )

            if acknowledged:
                print("[OTA] Success report acknowledged.")
            else:
                print("[OTA] Success acknowledgement did not match.")

        # ---------------------------------------------
        # FAILURE ACKNOWLEDGEMENT
        # ---------------------------------------------

        elif command_type == "ota_failure_ack":

            # Clean transfer artifacts before deleting the
            # failure report. If cleanup fails, retain report
            # for another retry after reconnect.
            cleaned = cleanup_failed_deployment(
                engine,
                deployment_id
            )

            if cleaned:
                acknowledged = engine.acknowledge_failure_report(
                    deployment_id
                )

                if acknowledged:
                    print("[OTA] Failure report acknowledged.")
                else:
                    print("[OTA] Failure acknowledgement did not match.")

            else:
                print("[OTA] Failure ACK cleanup could not complete.")

        else:
            raise ValueError(
                "Unsupported OTA command: " + str(command_type)
            )

        gc.collect()

        return True

    except Exception as error:
        print("[OTA] Command failed:", error)

        # If installation changed the filesystem, reboot into
        # boot.py instead of reporting a premature failure.
        if command_type == "ota_install":
            if recover_interrupted_installation(error):
                return False

        if command_type not in (
            "ota_ack",
            "ota_failure_ack",
        ):
            save_failure_report(
                deployment_id,
                version,
                error,
            )

            try:
                publish_status(
                    client,
                    {
                        "status": "failed",
                        "deploymentId": deployment_id,
                        "version": version,
                        "message": str(error)[:240],
                    }
                )

            except Exception as publish_error:
                print(
                    "[OTA] Failure status publish failed:",
                    publish_error
                )

        gc.collect()

        return False


print("[OTA] Runtime module ready.")