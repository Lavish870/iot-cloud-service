
import os
import ota


# =====================================================
# CURA OTA BOOT CONFIGURATION
# =====================================================

MAX_TRIAL_BOOT_ATTEMPTS = 2


# =====================================================
# FILESYSTEM HELPERS
# =====================================================

def remove_file(filename):
    try:
        os.remove(filename)
        return True
    except OSError:
        return False


def sync_filesystem():
    ota.sync_filesystem()


def cleanup_installation_metadata():
    """
    Remove temporary installation data.

    Success and failure reports are deliberately preserved.
    """

    files = [
        ota.STATE_FILE,
        ota.STATE_TEMP_FILE,
        ota.MANIFEST_FILE,
        ota.STAGED_FILE,
        ota.VERIFIED_FILE,
        ota.TEMP_FILE,
        ota.TRANSFER_FILE
    ]

    for filename in files:
        remove_file(filename)

    sync_filesystem()


# =====================================================
# ROLLBACK FAILURE REPORT
# =====================================================

def create_failure_report(manifest, reason):

    if not manifest:
        print(
            "[OTA BOOT] Cannot create failure report: manifest missing."
        )
        return False

    deployment_id = manifest.get("deploymentId")

    if not deployment_id:
        return False

    report = {
        "deploymentId": deployment_id,
        "version": manifest.get("version", "unknown"),
        "status": "failed",
        "message": str(reason)[:200]
    }

    try:

        ota.write_json_file(
            ota.FAILURE_REPORT_FILE,
            report
        )

        print(
            "[OTA BOOT] Failure report saved:",
            deployment_id
        )

        return True

    except Exception as error:

        print(
            "[OTA BOOT] Could not save failure report:",
            error
        )

        return False


# =====================================================
# RESTORE PREVIOUS APPLICATION
# =====================================================

def rollback_ota(reason="Unknown reason"):

    print(
        "[OTA BOOT] Starting firmware rollback."
    )

    print(
        "[OTA BOOT] Reason:",
        reason
    )

    manifest = ota.read_json_file(
        ota.MANIFEST_FILE
    )

    try:

        if ota.file_exists(ota.BACKUP_FILE):

            # Remove currently installed firmware.
            if ota.file_exists(ota.MAIN_FILE):
                remove_file(ota.MAIN_FILE)

            # Restore previous working firmware.
            os.rename(
                ota.BACKUP_FILE,
                ota.MAIN_FILE
            )

            sync_filesystem()

        elif not ota.file_exists(ota.MAIN_FILE):

            raise OSError(
                "Neither current application nor backup exists."
            )

        # Save failure information before cleaning metadata.
        create_failure_report(
            manifest,
            reason
        )

        # Remove installation metadata but preserve reports.
        cleanup_installation_metadata()

        print(
            "[OTA BOOT] Previous application restored."
        )

        return True

    except Exception as error:

        print(
            "[OTA BOOT] Rollback failed:",
            error
        )

        return False


# =====================================================
# RECOVER INTERRUPTED INSTALLATION
# =====================================================

def recover_interrupted_installation():

    print(
        "[OTA BOOT] Interrupted installation detected."
    )

    return rollback_ota(
        "Power failure during firmware installation."
    )


# =====================================================
# START FIRST TRIAL BOOT
# =====================================================

def begin_trial_boot(manifest):

    if not ota.file_exists(ota.BACKUP_FILE):

        return rollback_ota(
            "Previous firmware backup is missing."
        )

    if not ota.file_exists(ota.MAIN_FILE):

        return rollback_ota(
            "New application file is missing."
        )

    manifest["trialBoots"] = 1

    try:

        # Save attempt count before activating trial state.
        ota.write_json_file(
            ota.MANIFEST_FILE,
            manifest
        )

        ota.write_boot_state("trial")

        print(
            "[OTA BOOT] First trial boot started."
        )

        return True

    except Exception as error:

        print(
            "[OTA BOOT] Trial initialization failed:",
            error
        )

        return rollback_ota(
            "Unable to initialize trial boot."
        )


# =====================================================
# CHECK TRIAL BOOT
# =====================================================

def continue_trial_boot(manifest):

    if not ota.file_exists(ota.MAIN_FILE):

        return rollback_ota(
            "New application is missing during trial."
        )

    if not ota.file_exists(ota.BACKUP_FILE):

        return rollback_ota(
            "Rollback backup is missing during trial."
        )

    attempts = manifest.get(
        "trialBoots",
        1
    )

    if (
        not isinstance(attempts, int) or
        isinstance(attempts, bool) or
        attempts < 1
    ):
        attempts = 1

    print(
        "[OTA BOOT] Previous trial attempts:",
        attempts
    )

    if attempts >= MAX_TRIAL_BOOT_ATTEMPTS:

        return rollback_ota(
            "Maximum trial boot attempts exceeded."
        )

    manifest["trialBoots"] = attempts + 1

    try:

        ota.write_json_file(
            ota.MANIFEST_FILE,
            manifest
        )

        print(
            "[OTA BOOT] Trial attempt:",
            manifest["trialBoots"]
        )

        return True

    except Exception as error:

        print(
            "[OTA BOOT] Trial counter update failed:",
            error
        )

        return rollback_ota(
            "Unable to update trial boot counter."
        )


# =====================================================
# HANDLE CONFIRMED UPDATE
# =====================================================

def handle_confirmed_update():

    report = ota.get_pending_report()

    if not report:

        # A confirmed state without a report is unexpected.
        if ota.file_exists(ota.BACKUP_FILE):

            return rollback_ota(
                "Confirmed update has no success report."
            )

        cleanup_installation_metadata()

        return True

    print(
        "[OTA BOOT] Firmware health check was confirmed."
    )

    print(
        "[OTA BOOT] Waiting for backend acknowledgement."
    )

    # Do not delete backup or success report here.
    return True


# =====================================================
# COMPLETE OLD ROLLBACK STATE
# =====================================================

def handle_legacy_rollback_state():

    # Previous boot.py versions could leave this state.
    # Preserve any failure report already generated.
    if ota.file_exists(ota.BACKUP_FILE):

        return rollback_ota(
            "Recovering previous rollback state."
        )

    cleanup_installation_metadata()

    return True


# =====================================================
# MAIN OTA RECOVERY MANAGER
# =====================================================

def recover_ota():

    print("")
    print("================================")
    print("         CURA OTA BOOT")
    print("================================")

    state = ota.read_boot_state()

    if state is None:

        print(
            "[OTA BOOT] Normal startup."
        )

        return "normal"

    print(
        "[OTA BOOT] Detected state:",
        state
    )

    # ---------------------------------------------
    # INSTALLATION WAS INTERRUPTED
    # ---------------------------------------------

    if state == "installing":

        success = recover_interrupted_installation()

        return (
            "rolled_back"
            if success
            else "rollback_failed"
        )

    # ---------------------------------------------
    # FIRST BOOT AFTER INSTALLATION
    # ---------------------------------------------

    if state == "pending":

        manifest = ota.read_json_file(
            ota.MANIFEST_FILE
        )

        if not manifest:

            success = rollback_ota(
                "OTA deployment manifest is missing."
            )

            return (
                "rolled_back"
                if success
                else "rollback_failed"
            )

        success = begin_trial_boot(
            manifest
        )

        return (
            "trial"
            if success
            else "rollback_failed"
        )

    # ---------------------------------------------
    # TRIAL BOOT
    # ---------------------------------------------

    if state == "trial":

        manifest = ota.read_json_file(
            ota.MANIFEST_FILE
        )

        if not manifest:

            success = rollback_ota(
                "Trial manifest is missing."
            )

            return (
                "rolled_back"
                if success
                else "rollback_failed"
            )

        # confirm_update() writes the report before
        # switching state to confirmed.
        #
        # If power fails between those operations,
        # the report proves that health check passed.

        report = ota.get_pending_report()

        if report:

            if (
                report.get("deploymentId") !=
                manifest.get("deploymentId")
            ):

                success = rollback_ota(
                    "Trial success report does not match manifest."
                )

                return (
                    "rolled_back"
                    if success
                    else "rollback_failed"
                )

            ota.write_boot_state("confirmed")

            return (
                "confirmed"
            )

        success = continue_trial_boot(
            manifest
        )

        return (
            "trial"
            if success
            else "rolled_back"
        )

    # ---------------------------------------------
    # HEALTH CHECK PASSED, WAITING FOR BACKEND ACK
    # ---------------------------------------------

    if state == "confirmed":

        success = handle_confirmed_update()

        return (
            "confirmed"
            if success
            else "rollback_failed"
        )

    # ---------------------------------------------
    # OLD ROLLBACK STATE
    # ---------------------------------------------

    if state == "rollback_complete":

        success = handle_legacy_rollback_state()

        return (
            "rolled_back"
            if success
            else "rollback_failed"
        )

    # ---------------------------------------------
    # UNKNOWN OR CORRUPTED STATE
    # ---------------------------------------------

    print(
        "[OTA BOOT] Unknown OTA state detected."
    )

    if ota.file_exists(ota.BACKUP_FILE):

        success = rollback_ota(
            "Unknown or corrupted OTA boot state."
        )

        return (
            "rolled_back"
            if success
            else "rollback_failed"
        )

    # Do not delete pending failure/success reports.
    cleanup_installation_metadata()

    if ota.file_exists(ota.MAIN_FILE):

        return "recovery_unavailable"

    return "recovery_failed"


# =====================================================
# AUTOMATIC BOOT EXECUTION
# =====================================================

try:

    OTA_BOOT_RESULT = recover_ota()

    print(
        "[OTA BOOT] Result:",
        OTA_BOOT_RESULT
    )

except Exception as error:

    print(
        "[OTA BOOT] Critical recovery error:",
        error
    )

    if ota.file_exists(ota.BACKUP_FILE):

        rollback_ota(
            "Unexpected boot recovery exception."
        )


print(
    "[OTA BOOT] Boot process completed."
)

print("")
