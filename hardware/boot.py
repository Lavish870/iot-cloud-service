import gc
import sys


# =====================================================
# CURA LIGHTWEIGHT BOOT LOADER
# =====================================================

print("[CURA] Starting boot recovery...")

try:
    import ota_boot

    ota_boot.recover()

except Exception as error:
    print("[CURA] Boot recovery failed:", error)
    raise

finally:
    # Remove the recovery module from the import cache.
    try:
        sys.modules.pop("ota_boot", None)
    except Exception:
        pass

    # Remove the module reference.
    try:
        del ota_boot
    except NameError:
        pass

    # Release unused Python heap memory.
    gc.collect()

print("[CURA] Boot completed.")
print("[CURA] Free heap:", gc.mem_free(), "bytes")