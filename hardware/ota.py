
import os
import ubinascii
import ujson

try:
    import uhashlib as hashlib
except ImportError:
    import hashlib


# =====================================================
# CURA OTA CONFIGURATION
# =====================================================

MAIN_FILE = "main.py"
TEMP_FILE = "main.py.ota.tmp"
STAGED_FILE = "main.py.ota"
BACKUP_FILE = "main.py.bak"

STATE_FILE = ".cura_ota_state"
STATE_TEMP_FILE = ".cura_ota_state.tmp"

TRANSFER_FILE = ".cura_ota_transfer.json"
VERIFIED_FILE = ".cura_ota_verified.json"
MANIFEST_FILE = ".cura_ota_manifest.json"

REPORT_FILE = ".cura_ota_report.json"
FAILURE_REPORT_FILE = ".cura_ota_failure.json"

VERSION_FILE = ".cura_app_version"

CHUNK_SIZE = 384
MAX_ARTIFACT_SIZE = 128 * 1024
MIN_FREE_SPACE_MARGIN = 4096

_active_update = None
_file_handle = None
_hasher = None


# =====================================================
# FILESYSTEM HELPERS
# =====================================================

def file_exists(filename):
    return filename in os.listdir()


def remove_file(filename):
    try:
        os.remove(filename)
        return True
    except OSError:
        return False


def sync_filesystem():
    sync = getattr(os, "sync", None)

    if sync:
        sync()


def get_file_size(filename):
    try:
        return os.stat(filename)[6]
    except OSError:
        return -1


def available_space():
    stats = os.statvfs(".")

    block_size = stats[1] or stats[0]
    available_blocks = stats[4] or stats[3]

    return block_size * available_blocks


def read_text_file(filename):
    if not file_exists(filename):
        return None

    try:
        with open(filename, "r") as file:
            return file.read().strip()
    except Exception:
        return None


def read_json_file(filename):
    if not file_exists(filename):
        return None

    try:
        with open(filename, "r") as file:
            value = ujson.loads(file.read())

        if not isinstance(value, dict):
            return None

        return value

    except Exception:
        return None


def write_json_file(filename, value):
    temporary = filename + ".tmp"

    remove_file(temporary)

    with open(temporary, "w") as file:
        file.write(ujson.dumps(value))
        file.flush()

    sync_filesystem()

    remove_file(filename)

    os.rename(
        temporary,
        filename
    )

    sync_filesystem()


def write_text_file(filename, value):
    temporary = filename + ".tmp"

    remove_file(temporary)

    with open(temporary, "w") as file:
        file.write(str(value))
        file.flush()

    sync_filesystem()

    remove_file(filename)

    os.rename(
        temporary,
        filename
    )

    sync_filesystem()


# =====================================================
# BOOT STATE
# =====================================================

def read_boot_state():
    if not file_exists(STATE_FILE):
        return None

    try:
        with open(STATE_FILE, "r") as file:
            return file.read().strip()

    except Exception:
        return "invalid"


def write_boot_state(state):
    remove_file(STATE_TEMP_FILE)

    with open(STATE_TEMP_FILE, "w") as file:
        file.write(state)
        file.flush()

    sync_filesystem()

    remove_file(STATE_FILE)

    os.rename(
        STATE_TEMP_FILE,
        STATE_FILE
    )

    sync_filesystem()


def is_trial_boot():
    return (
        read_boot_state() == "trial" and
        file_exists(BACKUP_FILE)
    )


# =====================================================
# TRANSFER STATE
# =====================================================

def reset_transfer_state():
    global _active_update
    global _file_handle
    global _hasher

    if _file_handle is not None:
        try:
            _file_handle.close()
        except Exception:
            pass

    _file_handle = None
    _hasher = None
    _active_update = None


def get_digest():
    if _hasher is None:
        raise ValueError("OTA checksum is unavailable.")

    return ubinascii.hexlify(
        _hasher.digest()
    ).decode()


def get_status():
    if _active_update is None:

        verified = read_json_file(
            VERIFIED_FILE
        )

        if verified:
            return {
                "deploymentId": verified["deploymentId"],
                "version": verified["version"],
                "status": "verified",
                "progress": 100,
                "received_bytes": verified["artifactSize"],
                "artifact_size": verified["artifactSize"],
                "received_chunks": verified["chunkCount"],
                "total_chunks": verified["chunkCount"]
            }

        return {
            "status": "idle",
            "progress": 0
        }

    received = _active_update["received_bytes"]
    expected = _active_update["artifact_size"]

    progress = int(
        received * 100 / expected
    ) if expected else 0

    return {
        "deploymentId": _active_update["deployment_id"],
        "version": _active_update["version"],
        "status": _active_update["status"],
        "progress": progress,
        "received_bytes": received,
        "artifact_size": expected,
        "received_chunks": _active_update["next_chunk"],
        "total_chunks": _active_update["chunk_count"]
    }


# =====================================================
# TRANSFER METADATA
# =====================================================

def persist_transfer_state():
    if _active_update is None:
        return

    metadata = {
        "deployment_id": _active_update["deployment_id"],
        "version": _active_update["version"],
        "artifact_size": _active_update["artifact_size"],
        "expected_sha256": _active_update["expected_sha256"],
        "chunk_count": _active_update["chunk_count"],
        "next_chunk": _active_update["next_chunk"],
        "received_bytes": _active_update["received_bytes"],
        "last_chunk_sha256": _active_update.get(
            "last_chunk_sha256"
        )
    }

    write_json_file(
        TRANSFER_FILE,
        metadata
    )


def recover_transfer():
    global _active_update
    global _file_handle
    global _hasher

    if _active_update is not None:
        return get_status()

    metadata = read_json_file(TRANSFER_FILE)

    if not metadata or not file_exists(TEMP_FILE):
        return get_status()

    try:
        deployment_id = metadata["deployment_id"]
        artifact_size = metadata["artifact_size"]
        next_chunk = metadata["next_chunk"]
        chunk_count = metadata["chunk_count"]
        received_bytes = metadata["received_bytes"]

        if not isinstance(deployment_id, str):
            raise ValueError("Invalid saved deployment ID.")

        if not isinstance(artifact_size, int):
            raise ValueError("Invalid saved firmware size.")

        if not isinstance(next_chunk, int):
            raise ValueError("Invalid saved chunk index.")

        if not isinstance(chunk_count, int):
            raise ValueError("Invalid saved chunk count.")

        if not isinstance(received_bytes, int):
            raise ValueError("Invalid saved byte count.")

        expected_bytes = min(
            next_chunk * CHUNK_SIZE,
            artifact_size
        )

        if (
            artifact_size < 1 or
            artifact_size > MAX_ARTIFACT_SIZE or
            next_chunk < 0 or
            next_chunk > chunk_count or
            received_bytes != expected_bytes or
            get_file_size(TEMP_FILE) != received_bytes
        ):
            raise ValueError(
                "Saved OTA transfer is inconsistent."
            )

        _hasher = hashlib.sha256()

        with open(TEMP_FILE, "rb") as file:
            while True:
                chunk = file.read(512)

                if not chunk:
                    break

                _hasher.update(chunk)

        _file_handle = open(
            TEMP_FILE,
            "ab"
        )

        _active_update = {
            "deployment_id": deployment_id,
            "version": metadata["version"],
            "artifact_size": artifact_size,
            "expected_sha256": metadata["expected_sha256"],
            "chunk_count": chunk_count,
            "next_chunk": next_chunk,
            "received_bytes": received_bytes,
            "last_chunk_sha256": metadata.get(
                "last_chunk_sha256"
            ),
            "status": "downloading"
        }

        print(
            "[OTA] Previous transfer recovered:",
            deployment_id
        )

        return get_status()

    except Exception as error:

        print(
            "[OTA] Transfer recovery failed:",
            error
        )

        reset_transfer_state()

        remove_file(TEMP_FILE)
        remove_file(TRANSFER_FILE)

        return get_status()


# =====================================================
# VALIDATE OTA START COMMAND
# =====================================================

def validate_start_command(command):
    if not isinstance(command, dict):
        raise ValueError("Invalid OTA command.")

    deployment_id = command.get("deploymentId")
    version = command.get("version")
    artifact_name = command.get("artifactName")
    artifact_size = command.get("artifactSize")
    expected_sha256 = command.get("sha256")
    chunk_size = command.get("chunkSize")
    chunk_count = command.get("chunkCount")

    if (
        not isinstance(deployment_id, str) or
        len(deployment_id) != 24
    ):
        raise ValueError("Invalid deployment ID.")

    for character in deployment_id:
        if character not in "0123456789abcdefABCDEF":
            raise ValueError("Invalid deployment ID.")

    if (
        not isinstance(version, str) or
        not version or
        len(version) > 32
    ):
        raise ValueError("Invalid firmware version.")

    if artifact_name != "main.py":
        raise ValueError("Unsupported firmware artifact.")

    if (
        not isinstance(artifact_size, int) or
        isinstance(artifact_size, bool) or
        artifact_size < 1 or
        artifact_size > MAX_ARTIFACT_SIZE
    ):
        raise ValueError("Invalid firmware size.")

    if (
        not isinstance(expected_sha256, str) or
        len(expected_sha256) != 64
    ):
        raise ValueError("Invalid SHA-256 checksum.")

    for character in expected_sha256:
        if character not in "0123456789abcdefABCDEF":
            raise ValueError("Invalid SHA-256 checksum.")

    if (
        not isinstance(chunk_size, int) or
        isinstance(chunk_size, bool) or
        chunk_size != CHUNK_SIZE
    ):
        raise ValueError("Unsupported OTA chunk size.")

    expected_chunks = (
        artifact_size + CHUNK_SIZE - 1
    ) // CHUNK_SIZE

    if (
        not isinstance(chunk_count, int) or
        isinstance(chunk_count, bool) or
        chunk_count != expected_chunks
    ):
        raise ValueError("Invalid OTA chunk count.")

    return {
        "deployment_id": deployment_id,
        "version": version,
        "artifact_size": artifact_size,
        "expected_sha256": expected_sha256.lower(),
        "chunk_count": chunk_count
    }


# =====================================================
# START OTA TRANSFER
# =====================================================

def start_update(command):
    global _active_update
    global _file_handle
    global _hasher

    requested = validate_start_command(command)

    if _active_update is None:
        recover_transfer()

    if _active_update is not None:

        if (
            _active_update["deployment_id"] ==
            requested["deployment_id"]
        ):
            if (
                _active_update["version"] != requested["version"] or
                _active_update["expected_sha256"] != requested["expected_sha256"] or
                _active_update["artifact_size"] != requested["artifact_size"]
            ):
                raise ValueError(
                    "OTA deployment metadata changed unexpectedly."
                )

            return get_status()

        raise ValueError(
            "Another OTA transfer is already active."
        )

    if file_exists(REPORT_FILE):
        raise ValueError(
            "Previous OTA deployment is awaiting acknowledgement."
        )

    if file_exists(FAILURE_REPORT_FILE):
        raise ValueError(
            "Previous OTA failure report is awaiting acknowledgement."
        )

    if file_exists(BACKUP_FILE) or read_boot_state() is not None:
        raise ValueError(
            "A previous OTA installation needs recovery or confirmation."
        )

    if file_exists(VERIFIED_FILE):
        raise ValueError(
            "A verified firmware update is awaiting installation."
        )

    required_space = (
        requested["artifact_size"] +
        MIN_FREE_SPACE_MARGIN
    )

    if available_space() < required_space:
        raise ValueError(
            "Insufficient flash storage for OTA update."
        )

    remove_file(TEMP_FILE)
    remove_file(STAGED_FILE)
    remove_file(TRANSFER_FILE)
    remove_file(VERIFIED_FILE)

    try:

        _file_handle = open(
            TEMP_FILE,
            "wb"
        )

        _hasher = hashlib.sha256()

        _active_update = {
            "deployment_id": requested["deployment_id"],
            "version": requested["version"],
            "artifact_size": requested["artifact_size"],
            "expected_sha256": requested["expected_sha256"],
            "chunk_count": requested["chunk_count"],
            "next_chunk": 0,
            "received_bytes": 0,
            "last_chunk_sha256": None,
            "status": "downloading"
        }

        persist_transfer_state()

        print(
            "[OTA] Transfer started:",
            requested["version"]
        )

        return get_status()

    except Exception:

        reset_transfer_state()

        remove_file(TEMP_FILE)
        remove_file(TRANSFER_FILE)

        raise


# =====================================================
# RECEIVE FIRMWARE CHUNK
# =====================================================

def write_chunk(index, encoded_data, deployment_id=None):

    if _active_update is None:
        recover_transfer()

    if _active_update is None:
        raise ValueError("No OTA transfer is active.")

    if _active_update["status"] != "downloading":
        raise ValueError("Transfer is not accepting chunks.")

    if (
        deployment_id is not None and
        deployment_id != _active_update["deployment_id"]
    ):
        raise ValueError(
            "Chunk belongs to another deployment."
        )

    if (
        not isinstance(index, int) or
        isinstance(index, bool) or
        index < 0
    ):
        raise ValueError("Invalid OTA chunk index.")

    if (
        not isinstance(encoded_data, str) or
        len(encoded_data) > 520
    ):
        raise ValueError("Invalid OTA chunk payload.")

    try:

        chunk = ubinascii.a2b_base64(
            encoded_data.encode()
        )

    except Exception:

        raise ValueError(
            "Firmware chunk decoding failed."
        )

    if not chunk or len(chunk) > CHUNK_SIZE:
        raise ValueError("Invalid firmware chunk size.")

    chunk_hash = ubinascii.hexlify(
        hashlib.sha256(chunk).digest()
    ).decode()

    # Retransmitted previous chunk: acknowledge it again.
    if index == _active_update["next_chunk"] - 1:

        if (
            chunk_hash ==
            _active_update.get("last_chunk_sha256")
        ):
            return get_status()

        raise ValueError(
            "Duplicate chunk does not match the previous chunk."
        )

    if index != _active_update["next_chunk"]:
        raise ValueError("Unexpected OTA chunk index.")

    remaining = (
        _active_update["artifact_size"] -
        _active_update["received_bytes"]
    )

    expected_size = min(
        CHUNK_SIZE,
        remaining
    )

    if len(chunk) != expected_size:
        raise ValueError(
            "Unexpected firmware chunk length."
        )

    written = _file_handle.write(chunk)

    if written != len(chunk):
        raise OSError(
            "Firmware storage write was incomplete."
        )

    _file_handle.flush()
    sync_filesystem()

    _hasher.update(chunk)

    _active_update["received_bytes"] += len(chunk)
    _active_update["next_chunk"] += 1
    _active_update["last_chunk_sha256"] = chunk_hash

    # Persist before acknowledging the received chunk.
    persist_transfer_state()

    return get_status()


# =====================================================
# VERIFY DOWNLOADED FIRMWARE
# =====================================================

def verify_update(deployment_id=None):
    global _file_handle

    if _active_update is None:
        recover_transfer()

    if _active_update is None:
        raise ValueError("No OTA transfer is active.")

    if (
        deployment_id is not None and
        deployment_id != _active_update["deployment_id"]
    ):
        raise ValueError(
            "Verification belongs to another deployment."
        )

    if _active_update["status"] != "downloading":
        raise ValueError(
            "Transfer cannot be verified."
        )

    if (
        _active_update["next_chunk"] !=
        _active_update["chunk_count"]
    ):
        raise ValueError(
            "Firmware transfer is incomplete."
        )

    if (
        _active_update["received_bytes"] !=
        _active_update["artifact_size"]
    ):
        raise ValueError(
            "Firmware file size mismatch."
        )

    _file_handle.flush()
    sync_filesystem()

    _file_handle.close()
    _file_handle = None

    actual_sha256 = get_digest()

    if actual_sha256 != _active_update["expected_sha256"]:

        print(
            "[OTA] SHA-256 verification failed."
        )

        reset_transfer_state()

        remove_file(TEMP_FILE)
        remove_file(TRANSFER_FILE)

        raise ValueError(
            "Firmware SHA-256 verification failed."
        )

    try:

        remove_file(STAGED_FILE)

        os.rename(
            TEMP_FILE,
            STAGED_FILE
        )

        sync_filesystem()

        verified = {
            "deploymentId": _active_update["deployment_id"],
            "version": _active_update["version"],
            "sha256": actual_sha256,
            "artifactSize": _active_update["artifact_size"],
            "chunkCount": _active_update["chunk_count"]
        }

        write_json_file(
            VERIFIED_FILE,
            verified
        )

        remove_file(TRANSFER_FILE)

        _active_update["status"] = "verified"

        print(
            "[OTA] Firmware verified:",
            _active_update["version"]
        )

        return get_status()

    except Exception:

        remove_file(STAGED_FILE)
        remove_file(VERIFIED_FILE)

        reset_transfer_state()

        raise


# =====================================================
# GET VERIFIED DEPLOYMENT
# =====================================================

def get_verified_deployment():

    if (
        _active_update is not None and
        _active_update["status"] == "verified"
    ):
        return {
            "deploymentId": _active_update["deployment_id"],
            "version": _active_update["version"],
            "sha256": _active_update["expected_sha256"]
        }

    return read_json_file(
        VERIFIED_FILE
    )


# =====================================================
# INSTALL VERIFIED FIRMWARE
# =====================================================

def install_verified(deployment_id=None):

    verified = get_verified_deployment()

    if not verified:
        raise ValueError(
            "No verified firmware is available."
        )

    verified_id = verified.get("deploymentId")

    if (
        deployment_id is not None and
        deployment_id != verified_id
    ):
        raise ValueError(
            "Installation belongs to another deployment."
        )

    if read_boot_state() is not None:
        raise ValueError(
            "Another OTA installation is already active."
        )

    if file_exists(BACKUP_FILE):
        raise ValueError(
            "Previous application backup already exists."
        )

    if not file_exists(MAIN_FILE):
        raise ValueError(
            "Current application file is missing."
        )

    if not file_exists(STAGED_FILE):
        raise ValueError(
            "Verified firmware file is missing."
        )

    current_version = (
        read_text_file(VERSION_FILE) or "unknown"
    )

    try:

        # Deployment identity must exist before replacing main.py.
        write_json_file(
            MANIFEST_FILE,
            {
                "deploymentId": verified["deploymentId"],
                "version": verified["version"],
                "sha256": verified["sha256"],
                "previousVersion": current_version,
                "trialBoots": 0
            }
        )

        write_boot_state("installing")

        # Preserve previous application for rollback.
        os.rename(
            MAIN_FILE,
            BACKUP_FILE
        )

        sync_filesystem()

        # Move verified firmware into its live location.
        os.rename(
            STAGED_FILE,
            MAIN_FILE
        )

        sync_filesystem()

        write_boot_state("pending")

        print(
            "[OTA] Application installed. Restart required."
        )

        return {
            "success": True,
            "deploymentId": verified["deploymentId"],
            "version": verified["version"],
            "status": "rebooting"
        }

    except Exception as error:

        print(
            "[OTA] Installation interrupted:",
            error
        )

        # boot.py will inspect the saved state and recover.
        raise


# =====================================================
# TRIAL BOOT INFORMATION
# =====================================================

def get_trial_deployment():

    if read_boot_state() != "trial":
        return None

    return read_json_file(
        MANIFEST_FILE
    )


# =====================================================
# CONFIRM SUCCESSFUL UPDATE
# =====================================================

def confirm_update():

    if read_boot_state() != "trial":
        return None

    manifest = read_json_file(
        MANIFEST_FILE
    )

    if (
        not manifest or
        not manifest.get("deploymentId") or
        not manifest.get("version")
    ):
        raise ValueError(
            "OTA trial manifest is missing or invalid."
        )

    if not file_exists(BACKUP_FILE):
        raise ValueError(
            "Previous application backup is missing."
        )

    report = {
        "deploymentId": manifest["deploymentId"],
        "version": manifest["version"],
        "sha256": manifest.get("sha256", "")
    }

    # Save report first. If power fails before changing the
    # state to confirmed, boot.py will detect this report.
    write_json_file(
        REPORT_FILE,
        report
    )

    write_text_file(
        VERSION_FILE,
        manifest["version"]
    )

    # Preserve old firmware until backend explicitly ACKs.
    write_boot_state("confirmed")

    print(
        "[OTA] Trial health check passed."
    )

    print(
        "[OTA] Previous firmware backup retained pending backend ACK."
    )

    return report


# =====================================================
# SUCCESS REPORT
# =====================================================

def get_pending_report():
    return read_json_file(
        REPORT_FILE
    )


def acknowledge_report(deployment_id):

    report = get_pending_report()

    if (
        not report or
        report.get("deploymentId") != deployment_id
    ):
        return False

    # Remove rollback copy only after backend acknowledgement.
    remove_file(BACKUP_FILE)

    sync_filesystem()

    remove_file(STATE_FILE)
    remove_file(STATE_TEMP_FILE)
    remove_file(MANIFEST_FILE)
    remove_file(VERIFIED_FILE)
    remove_file(TEMP_FILE)
    remove_file(TRANSFER_FILE)

    sync_filesystem()

    # Delete the report last.
    remove_file(REPORT_FILE)

    sync_filesystem()

    print(
        "[OTA] Backend acknowledged deployment:",
        deployment_id
    )

    print(
        "[OTA] Previous firmware backup removed."
    )

    return True


# =====================================================
# ROLLBACK FAILURE REPORT
# =====================================================

def get_pending_failure_report():
    return read_json_file(
        FAILURE_REPORT_FILE
    )


def acknowledge_failure_report(deployment_id):

    report = get_pending_failure_report()

    if (
        not report or
        report.get("deploymentId") != deployment_id
    ):
        return False

    remove_file(FAILURE_REPORT_FILE)

    sync_filesystem()

    print(
        "[OTA] Backend acknowledged rollback failure report:",
        deployment_id
    )

    return True


# =====================================================
# APPLICATION VERSION
# =====================================================

def get_application_version():

    version = read_text_file(
        VERSION_FILE
    )

    if not version:
        return "unknown"

    return version


# =====================================================
# CANCEL ACTIVE TRANSFER
# =====================================================

def abort_update():

    if _active_update is None:
        return False

    if _active_update["status"] in (
        "installing",
        "rebooting"
    ):
        raise ValueError(
            "An installation cannot be cancelled."
        )

    reset_transfer_state()

    remove_file(TEMP_FILE)
    remove_file(TRANSFER_FILE)
    remove_file(STAGED_FILE)
    remove_file(VERIFIED_FILE)

    sync_filesystem()

    print(
        "[OTA] Transfer cancelled."
    )

    return True


# =====================================================
# MODULE INITIALIZATION
# =====================================================

print(
    "[OTA] OTA manager loaded."
)
