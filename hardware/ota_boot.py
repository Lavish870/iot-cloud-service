import os
import ujson


# =====================================================
# CURA OTA BOOT RECOVERY
# =====================================================

MAIN_FILE = "main.py"
BACKUP_FILE = "main.py.bak"
STAGED_FILE = "main.py.ota"

STATE_FILE = ".cura_ota_state"
STATE_TEMP_FILE = ".cura_ota_state.tmp"

MANIFEST_FILE = ".cura_ota_manifest.json"
VERIFIED_FILE = ".cura_ota_verified.json"

TEMP_FILE = "main.py.ota.tmp"
TRANSFER_FILE = ".cura_ota_transfer.json"

REPORT_FILE = ".cura_ota_report.json"
REPORT_TEMP_FILE = ".cura_ota_report.json.tmp"

FAILURE_REPORT_FILE = ".cura_ota_failure.json"
FAILURE_TEMP_FILE = ".cura_ota_failure.json.tmp"

VERSION_FILE = ".cura_app_version"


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
    except Exception:
        pass


def sync_filesystem():
    sync = getattr(os, "sync", None)

    if sync:
        sync()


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


def write_json(filename, temporary, value):
    remove_file(temporary)

    with open(temporary, "w") as file:
        file.write(ujson.dumps(value))
        file.flush()

    sync_filesystem()

    remove_file(filename)
    os.rename(temporary, filename)

    sync_filesystem()


def write_text(filename, temporary, value):
    remove_file(temporary)

    with open(temporary, "w") as file:
        file.write(str(value))
        file.flush()

    sync_filesystem()

    remove_file(filename)
    os.rename(temporary, filename)

    sync_filesystem()


# =====================================================
# OTA STATE
# =====================================================

def read_state():
    if not file_exists(STATE_FILE):
        return None

    state = read_text(STATE_FILE)

    if not state:
        return "invalid"

    return state


def save_state(state):
    write_text(
        STATE_FILE,
        STATE_TEMP_FILE,
        state
    )


# =====================================================
# SUCCESS REPORT VALIDATION
# =====================================================

def is_valid_success_report(manifest, report):
    if not isinstance(manifest, dict):
        return False

    if not isinstance(report, dict):
        return False

    deployment_id = manifest.get("deploymentId")
    version = manifest.get("version")

    if not deployment_id or not version:
        return False

    return (
        report.get("deploymentId") == deployment_id
        and report.get("version") == version
    )


def restore_confirmed_version(manifest):
    version = manifest.get("version")

    if version:
        write_text(
            VERSION_FILE,
            VERSION_FILE + ".tmp",
            version
        )


def recover_success_report(manifest):
    report = read_json(REPORT_FILE)

    if is_valid_success_report(manifest, report):
        restore_confirmed_version(manifest)
        save_state("confirmed")

        print("[OTA] Previous success confirmation recovered.")
        return True

    return False


def ensure_success_report(manifest):
    if not isinstance(manifest, dict):
        raise ValueError("Confirmed OTA manifest is missing.")

    deployment_id = manifest.get("deploymentId")
    version = manifest.get("version")

    if not deployment_id or not version:
        raise ValueError("Confirmed OTA metadata is invalid.")

    report = {
        "deploymentId": deployment_id,
        "version": version,
        "sha256": manifest.get("sha256", "")
    }

    existing = read_json(REPORT_FILE)

    if is_valid_success_report(manifest, existing):
        return

    write_json(
        REPORT_FILE,
        REPORT_TEMP_FILE,
        report
    )

    print("[OTA] Success report restored.")


# =====================================================
# FAILURE REPORT
# =====================================================

def create_failure_report(manifest, reason):
    if not isinstance(manifest, dict):
        return False

    deployment_id = manifest.get("deploymentId")

    if not deployment_id:
        return False

    report = {
        "deploymentId": deployment_id,
        "version": manifest.get("version", "unknown"),
        "message": str(reason)[:240]
    }

    try:
        write_json(
            FAILURE_REPORT_FILE,
            FAILURE_TEMP_FILE,
            report
        )

        print("[OTA] Failure report saved.")
        return True

    except Exception as error:
        # Failure reporting is best effort.
        # It must never prevent restoring the old firmware.
        print("[OTA] Could not save failure report:", error)
        return False


# =====================================================
# CLEANUP INTERRUPTED UPDATE
# =====================================================

def cleanup_update_files():
    remove_file(STAGED_FILE)
    remove_file(TEMP_FILE)
    remove_file(TRANSFER_FILE)
    remove_file(VERIFIED_FILE)

    sync_filesystem()


# =====================================================
# ROLLBACK
# =====================================================

def rollback(manifest, reason):
    print("[OTA] Rolling back update:", reason)

    # A rollback must never leave a success report behind.
    remove_file(REPORT_FILE)
    remove_file(REPORT_TEMP_FILE)

    # Best effort only. Never let report writing block rollback.
    create_failure_report(manifest, reason)

    if file_exists(BACKUP_FILE):

        remove_file(MAIN_FILE)

        try:
            os.rename(
                BACKUP_FILE,
                MAIN_FILE
            )

            sync_filesystem()

            print("[OTA] Previous firmware restored.")

        except Exception as error:
            print("[OTA] Firmware restoration failed:", error)
            raise

    elif not file_exists(MAIN_FILE):

        raise OSError(
            "Rollback failed: no application or backup found."
        )

    previous_version = None

    if isinstance(manifest, dict):
        previous_version = manifest.get("previousVersion")

    if previous_version:
        try:
            write_text(
                VERSION_FILE,
                VERSION_FILE + ".tmp",
                previous_version
            )
        except Exception as error:
            print("[OTA] Version restoration failed:", error)

    cleanup_update_files()

    remove_file(STATE_FILE)
    remove_file(STATE_TEMP_FILE)
    remove_file(MANIFEST_FILE)

    sync_filesystem()

    print("[OTA] Rollback completed.")


# =====================================================
# BOOT RECOVERY
# =====================================================

def recover():
    state = read_state()
    manifest = read_json(MANIFEST_FILE)

    has_backup = file_exists(BACKUP_FILE)
    has_main = file_exists(MAIN_FILE)

    print("[OTA] Boot state:", state or "none")

    # -------------------------------------------------
    # No OTA state
    # -------------------------------------------------

    if state is None:

        if (
            has_backup
            and has_main
            and recover_success_report(manifest)
        ):
            return

        if has_backup:
            rollback(
                manifest,
                "OTA state missing during recovery."
            )
            return

        if manifest and has_main:
            remove_file(MANIFEST_FILE)
            sync_filesystem()

        return

    # -------------------------------------------------
    # Installation interrupted
    # -------------------------------------------------

    if state == "installing":

        rollback(
            manifest,
            "Installation was interrupted."
        )
        return

    # -------------------------------------------------
    # First boot of new firmware
    # -------------------------------------------------

    if state == "pending":

        if not has_backup or not has_main:

            rollback(
                manifest,
                "Installed firmware or backup is missing."
            )
            return

        save_state("trial")

        print("[OTA] Trial boot started.")
        return

    # -------------------------------------------------
    # Trial boot
    # -------------------------------------------------

    if state == "trial":

        if (
            has_backup
            and has_main
            and recover_success_report(manifest)
        ):
            return

        rollback(
            manifest,
            "Trial boot did not complete successfully."
        )
        return

    # -------------------------------------------------
    # Firmware confirmed
    # -------------------------------------------------

    if state == "confirmed":

        if not has_main:

            rollback(
                manifest,
                "Confirmed application file is missing."
            )
            return

        restore_confirmed_version(manifest)
        ensure_success_report(manifest)

        print("[OTA] Firmware confirmed.")
        print("[OTA] Waiting for backend acknowledgement.")
        return

    # -------------------------------------------------
    # Invalid state
    # -------------------------------------------------

    rollback(
        manifest,
        "Invalid OTA boot state."
    )


# =====================================================
# MODULE ENTRY
# =====================================================

print("[OTA] Boot recovery module loaded.")