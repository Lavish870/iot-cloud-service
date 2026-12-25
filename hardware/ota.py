
import os
import machine
import ubinascii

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


def available_space():
    stats = os.statvfs(".")

    block_size = stats[1] or stats[0]
    available_blocks = stats[4] or stats[3]

    return block_size * available_blocks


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


# =====================================================
# MEMORY STATE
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
    return ubinascii.hexlify(
        _hasher.digest()
    ).decode()


def get_status():
    if _active_update is None:
        return {
            "status": "idle",
            "progress": 0
        }

    received = _active_update["received_bytes"]
    expected = _active_update["artifact_size"]

    progress = int(
        received * 100 / expected
    )

    return {
        "deployment_id": _active_update["deployment_id"],
        "version": _active_update["version"],
        "status": _active_update["status"],
        "progress": progress,
        "received_bytes": received,
        "artifact_size": expected,
        "received_chunks": _active_update["next_chunk"],
        "total_chunks": _active_update["chunk_count"]
    }


# =====================================================
# CHECK WHETHER DEVICE IS IN TRIAL BOOT
# =====================================================

def is_trial_boot():
    return (
        read_boot_state() == "trial" and
        file_exists(BACKUP_FILE)
    )


# =====================================================
# START OTA TRANSFER
# =====================================================

def start_update(command):

    global _active_update
    global _file_handle
    global _hasher

    if not isinstance(command, dict):
        raise ValueError("Invalid OTA command.")

    if _active_update is not None:
        raise ValueError("Another OTA transfer is active.")

    # Never overwrite an unconfirmed previous update.
    if (
        file_exists(BACKUP_FILE) or
        read_boot_state() is not None
    ):
        raise ValueError(
            "A previous OTA installation needs confirmation or recovery."
        )

    deployment_id = command.get("deploymentId")
    version = command.get("version")
    artifact_name = command.get("artifactName")
    artifact_size = command.get("artifactSize")
    expected_sha256 = command.get("sha256")
    chunk_count = command.get("chunkCount")

    if (
        not isinstance(deployment_id, str) or
        not deployment_id or
        len(deployment_id) > 64
    ):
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

    expected_sha256 = expected_sha256.lower()

    expected_chunks = (
        artifact_size + CHUNK_SIZE - 1
    ) // CHUNK_SIZE

    if (
        not isinstance(chunk_count, int) or
        isinstance(chunk_count, bool) or
        chunk_count != expected_chunks
    ):
        raise ValueError("Invalid OTA chunk count.")

    # Check available flash filesystem space.
    required_space = (
        artifact_size + MIN_FREE_SPACE_MARGIN
    )

    if available_space() < required_space:
        raise ValueError(
            "Insufficient flash storage for OTA update."
        )

    remove_file(TEMP_FILE)
    remove_file(STAGED_FILE)

    try:
        _file_handle = open(TEMP_FILE, "wb")
        _hasher = hashlib.sha256()

        _active_update = {
            "deployment_id": deployment_id,
            "version": version,
            "artifact_size": artifact_size,
            "expected_sha256": expected_sha256,
            "chunk_count": chunk_count,
            "next_chunk": 0,
            "received_bytes": 0,
            "status": "downloading"
        }

        print(
            "[OTA] Transfer started:",
            version
        )

        return get_status()

    except Exception:
        reset_transfer_state()
        remove_file(TEMP_FILE)
        raise


# =====================================================
# RECEIVE FIRMWARE CHUNK
# =====================================================

def write_chunk(index, encoded_data):

    if _active_update is None:
        raise ValueError("No OTA transfer is active.")

    if _active_update["status"] != "downloading":
        raise ValueError("Transfer is not accepting chunks.")

    if (
        not isinstance(index, int) or
        isinstance(index, bool) or
        index != _active_update["next_chunk"]
    ):
        raise ValueError("Unexpected or duplicate OTA chunk.")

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
        raise ValueError("Firmware chunk decoding failed.")

    if not chunk or len(chunk) > CHUNK_SIZE:
        raise ValueError("Invalid firmware chunk size.")

    remaining = (
        _active_update["artifact_size"] -
        _active_update["received_bytes"]
    )

    expected_size = min(
        CHUNK_SIZE,
        remaining
    )

    if len(chunk) != expected_size:
        raise ValueError("Unexpected firmware chunk length.")

    written = _file_handle.write(chunk)

    if written != len(chunk):
        raise OSError("Firmware storage write was incomplete.")

    _hasher.update(chunk)

    _active_update["received_bytes"] += len(chunk)
    _active_update["next_chunk"] += 1

    return get_status()


# =====================================================
# VERIFY DOWNLOADED FIRMWARE
# =====================================================

def verify_update():

    global _file_handle

    if _active_update is None:
        raise ValueError("No OTA transfer is active.")

    if _active_update["status"] != "downloading":
        raise ValueError("Transfer cannot be verified.")

    if (
        _active_update["next_chunk"] !=
        _active_update["chunk_count"]
    ):
        raise ValueError("Firmware transfer is incomplete.")

    if (
        _active_update["received_bytes"] !=
        _active_update["artifact_size"]
    ):
        raise ValueError("Firmware file size mismatch.")

    _file_handle.flush()
    _file_handle.close()
    _file_handle = None

    actual_sha256 = get_digest()

    if actual_sha256 != _active_update["expected_sha256"]:

        remove_file(TEMP_FILE)
        reset_transfer_state()

        raise ValueError("Firmware SHA-256 verification failed.")

    try:
        remove_file(STAGED_FILE)

        os.rename(
            TEMP_FILE,
            STAGED_FILE
        )

        sync_filesystem()

    except Exception:
        remove_file(TEMP_FILE)
        reset_transfer_state()
        raise

    _active_update["status"] = "verified"

    print(
        "[OTA] Firmware verified:",
        _active_update["version"]
    )

    return get_status()


# =====================================================
# INSTALL VERIFIED FIRMWARE
# =====================================================

def install_verified():

    global _active_update

    if not _active_update:
        raise ValueError("No OTA update is active.")

    if _active_update["status"] != "verified":
        raise ValueError("Firmware must be verified first.")

    if not file_exists(MAIN_FILE):
        raise ValueError("Current application file is missing.")

    if file_exists(BACKUP_FILE):
        raise ValueError("Previous application backup already exists.")

    if not file_exists(STAGED_FILE):
        raise ValueError("Verified firmware file is missing.")

    try:
        # Mark installation before changing application files.
        write_boot_state("installing")

        # Keep the old application for recovery.
        os.rename(
            MAIN_FILE,
            BACKUP_FILE
        )

        sync_filesystem()

        # Move verified application into its place.
        os.rename(
            STAGED_FILE,
            MAIN_FILE
        )

        sync_filesystem()

        # boot.py will change pending to trial on next startup.
        write_boot_state("pending")

        _active_update["status"] = "installing"

        print(
            "[OTA] Application installed. Restart required."
        )

        return {
            "success": True,
            "deployment_id": _active_update["deployment_id"],
            "version": _active_update["version"],
            "status": "rebooting"
        }

    except Exception as error:
        print(
            "[OTA] Installation interrupted:",
            error
        )

        # Trigger boot.py recovery on the next startup.
        try:
            machine.reset()
        except Exception:
            pass

        raise


# =====================================================
# CONFIRM SUCCESSFUL UPDATE
# =====================================================

def confirm_update():

    if read_boot_state() != "trial":
        return False

    if not file_exists(BACKUP_FILE):
        raise ValueError(
            "Previous application backup is missing."
        )

    try:
        # Remove previous application only after successful startup.
        os.remove(BACKUP_FILE)

        sync_filesystem()

        remove_file(STATE_FILE)
        remove_file(STATE_TEMP_FILE)

        sync_filesystem()

        print(
            "[OTA] Update confirmed successfully."
        )

        return True

    except Exception as error:
        print(
            "[OTA] Confirmation failed:",
            error
        )

        raise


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
    remove_file(STAGED_FILE)

    sync_filesystem()

    print("[OTA] Transfer cancelled.")

    return True


# =====================================================
# VERIFIED DEPLOYMENT INFORMATION
# =====================================================

def get_verified_deployment():

    if (
        _active_update is None or
        _active_update["status"] != "verified"
    ):
        return None

    return {
        "deployment_id": _active_update["deployment_id"],
        "version": _active_update["version"],
        "sha256": _active_update["expected_sha256"]
    }
