
import machine
import network
import dht
import time
import ujson

from umqtt.simple import MQTTClient

from config import (
    WIFI_SSID,
    WIFI_PASSWORD,
    MQTT_BROKER,
    MQTT_PORT,
    MQTT_USERNAME,
    MQTT_PASSWORD
)

# -----------------------------
# CURA DEVICE CONFIGURATION
# -----------------------------

DEVICE_ID = "esp8266-001"
MQTT_TOPIC = b"cura/devices/esp8266-001/telemetry"

sensor = dht.DHT11(machine.Pin(2))


# -----------------------------
# CONNECT TO WIFI
# -----------------------------

print("\n========== CURA IoT ==========")
print("[WiFi] Connecting...")

wlan = network.WLAN(network.STA_IF)
wlan.active(True)

if not wlan.isconnected():
    wlan.connect(WIFI_SSID, WIFI_PASSWORD)

    start = time.ticks_ms()

    while not wlan.isconnected():
        if time.ticks_diff(time.ticks_ms(), start) > 20000:
            raise OSError("WiFi connection timeout")

        time.sleep(1)

print("[WiFi] Connected!")
print("[WiFi] ESP8266 IP:", wlan.ifconfig()[0])


# -----------------------------
# CONNECT TO MQTT BROKER
# -----------------------------

print("[MQTT] Connecting to CURA broker...")

mqtt_client = MQTTClient(
    client_id=("cura-" + DEVICE_ID).encode(),
    server=MQTT_BROKER,
    port=MQTT_PORT,
    user=MQTT_USERNAME.encode(),
    password=MQTT_PASSWORD.encode(),
    keepalive=60
)

mqtt_client.connect()

print("[MQTT] Connected successfully!")
print("[MQTT] Topic:", MQTT_TOPIC)
print("[CURA] Sensor monitoring started.")


# -----------------------------
# READ AND PUBLISH SENSOR DATA
# -----------------------------

while True:

    try:
        sensor.measure()

        temperature = sensor.temperature()
        humidity = sensor.humidity()

        data = {
            "device_id": DEVICE_ID,
            "sensor": "DHT11",
            "temperature_c": temperature,
            "humidity_percent": humidity,
            "uptime_ms": time.ticks_ms()
        }

        payload = ujson.dumps(data).encode()

        mqtt_client.publish(MQTT_TOPIC, payload)

        print("\n========== CURA SENSOR DATA ==========")
        print("Temperature:", temperature, "°C")
        print("Humidity:", humidity, "%")
        print("[MQTT] Data published successfully!")
        print("======================================")

    except OSError as error:
        print("[ERROR] Sensor or MQTT error:", error)
        raise

    time.sleep(5)
