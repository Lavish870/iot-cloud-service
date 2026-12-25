import os

# =====================================================
# CURA OTA RECOVERY CONFIGURATION
# =====================================================

MAIN_FILE = "main.py"
BACKUP_FILE = "main.py.bak"
STAGED_FILE = "main.py.ota"
STATE_FILE = ".cura_ota_state"
STATE_TEMP_FILE = ".cura_ota_state.tmp"


# =====================================================
# FILE HELPERS
# =====================================================

def file_exists(filename):
    return filename in os.listdir()


def remove_file(filename):
    try:
        os.remove(filename)
        return True
    except OSError:
        return False


def read_state():
    if not file_exists(STATE_FILE):
        return None

    try:
        with open(STATE_FILE, "r") as file:
            return file.read().strip()

    except Exception as error:
        print("[OTA BOOT] State read failed:", error)
        return "invalid"


def write_state(state):
    # Prepare the new state before replacing the old one.
    remove_file(STATE_TEMP_FILE)

    with open(STATE_TEMP_FILE, "w") as file:
        file.write(state)

    remove_file(STATE_FILE)

    os.rename(
        STATE_TEMP_FILE,
        STATE_FILE
    )


# =====================================================
# RESTORE PREVIOUS APPLICATION
# =====================================================

def restore_previous_application():

    print("[OTA BOOT] Restoring previous application...")

    if not file_exists(BACKUP_FILE):

        print("[OTA BOOT] No backup available.")

        # A missing backup after successful confirmation
        # is not a reason to remove the current application.
        return False

    try:

        if file_exists(MAIN_FILE):
            os.remove(MAIN_FILE)

        os.rename(
            BACKUP_FILE,
            MAIN_FILE
        )

        remove_file(STAGED_FILE)
        remove_file(STATE_FILE)
        remove_file(STATE_TEMP_FILE)

        print(
            "[OTA BOOT] Previous application restored."
        )

        return True

    except Exception as error:

        print(
            "[OTA BOOT] Recovery failed:",
            error
        )

        return False


# =====================================================
# OTA BOOT RECOVERY
# =====================================================

def recover_ota():

    state = read_state()

    backup_exists = file_exists(BACKUP_FILE)

    print(
        "[OTA BOOT] Recovery check. State:",
        state
    )

    # -------------------------------------------------
    # CASE 1: Installation was interrupted.
    # -------------------------------------------------

    if state == "installing":

        if backup_exists:
            print(
                "[OTA BOOT] Interrupted installation detected."
            )

            restore_previous_application()

        else:
            # The original application was never moved.
            remove_file(STATE_FILE)
            remove_file(STATE_TEMP_FILE)

            print(
                "[OTA BOOT] Original application remains intact."
            )

        return

    # -------------------------------------------------
    # CASE 2: New application is ready for trial boot.
    # -------------------------------------------------

    if state == "pending":

        if (
            not backup_exists or
            not file_exists(MAIN_FILE)
        ):

            print(
                "[OTA BOOT] Incomplete installation detected."
            )

            if backup_exists:
                restore_previous_application()

            return

        try:

            # Mark that the new application is now being
            # given its first opportunity to start.
            write_state("trial")

            print(
                "[OTA BOOT] Starting application trial boot."
            )

        except Exception as error:

            print(
                "[OTA BOOT] Could not start trial boot:",
                error
            )

            restore_previous_application()

        return

    # -------------------------------------------------
    # CASE 3: Previous trial boot was not confirmed.
    # -------------------------------------------------

    if state == "trial":

        if backup_exists:

            print(
                "[OTA BOOT] Previous trial was not confirmed."
            )

            restore_previous_application()

        else:

            # Backup was already removed during successful
            # confirmation. Only state cleanup remains.
            remove_file(STATE_FILE)
            remove_file(STATE_TEMP_FILE)

            print(
                "[OTA BOOT] Update already confirmed."
            )

        return

    # -------------------------------------------------
    # CASE 4: Unknown or corrupted state.
    # -------------------------------------------------

    if state is not None:

        print(
            "[OTA BOOT] Invalid OTA state detected."
        )

        if backup_exists:
            restore_previous_application()
        else:
            remove_file(STATE_FILE)
            remove_file(STATE_TEMP_FILE)

        return

    # -------------------------------------------------
    # CASE 5: Interrupted file replacement without
    # a readable state marker.
    # -------------------------------------------------

    if backup_exists:

        print(
            "[OTA BOOT] Uncommitted backup detected."
        )

        restore_previous_application()

    else:

        # Normal startup. No OTA recovery required.
        print(
            "[OTA BOOT] Normal startup."
        )


# =====================================================
# EXECUTE RECOVERY
# =====================================================

try:

    recover_ota()

except Exception as error:

    print(
        "[OTA BOOT] Unexpected recovery error:",
        error
    )