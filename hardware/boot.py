# boot.py -- run on boot-up
import network
import time

SSID = "jo_gareeb_hove_na"
PASSWORD = "abcdefghi"

wifi = network.WLAN(network.STA_IF)
wifi.active(True)

if not wifi.isconnected():
    print("Connecting to Wi-Fi...")
    wifi.connect(SSID, PASSWORD)

    for i in range(15):
        if wifi.isconnected():
            break
        time.sleep(1)
        print("Waiting for connection...")

if wifi.isconnected():
    print("Wi-Fi connected!")
    print("IP address:", wifi.ifconfig()[0])
else:
    print("Wi-Fi connection failed!")