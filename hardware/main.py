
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

# ==============================
# CURA DEVICE CONFIGURATION
# ==============================

DEVICE_ID = "esp8266-001"

MQTT_TOPIC = (
    "cura/devices/" + DEVICE_ID + "/telemetry"
).encode()

COMMAND_TOPIC = (
    "cura/devices/" + DEVICE_ID + "/commands"
).encode()

SENSOR_PIN = 2

PUBLISH_INTERVAL_MS = 5000
WIFI_CONNECT_TIMEOUT_MS = 20000
MQTT_CONNECT_TIMEOUT_SECONDS = 10
RETRY_DELAY_SECONDS = 5

KEEPALIVE_SECONDS = 60
PING_INTERVAL_MS = 25000
PING_RESPONSE_TIMEOUT_MS = 15000

sensor = dht.DHT11(machine.Pin(SENSOR_PIN))
wlan = network.WLAN(network.STA_IF)


# ==============================
# WIFI CONNECTION
# ==============================

def connect_wifi():

    wlan.active(True)

    while not wlan.isconnected():

        print("[WiFi] Connecting to:", WIFI_SSID)

        try:
            wlan.connect(WIFI_SSID, WIFI_PASSWORD)
        except Exception as error:
            print("[WiFi] Connection request:", error)

        started_at = time.ticks_ms()

        while not wlan.isconnected():

            if time.ticks_diff(
                time.ticks_ms(), started_at
            ) >= WIFI_CONNECT_TIMEOUT_MS:

                print("[WiFi] Timeout. Retrying...")

                try:
                    wlan.disconnect()
                except Exception:
                    pass

                break

            time.sleep(1)

        if not wlan.isconnected():
            time.sleep(RETRY_DELAY_SECONDS)

    print("[WiFi] Connected!")
    print("[WiFi] IP:", wlan.ifconfig()[0])


# ==============================
# MQTT CONNECTION HELPERS
# ==============================

def close_mqtt(client):

    if client is None:
        return

    try:
        client.disconnect()
        return
    except Exception:
        pass

    try:
        sock = getattr(client, "sock", None)

        if sock:
            sock.close()

    except Exception:
        pass


def handle_command(topic, message):

    try:
        command = ujson.loads(message.decode())

    except Exception as error:
        print("[MQTT] Invalid command:", error)
        return

    print("[MQTT] Command received:", command)

    print(
        "[MQTT] No actuator configured on this DHT11 device."
    )


def connect_mqtt():

    print("[MQTT] Connecting to broker...")
    print("[MQTT] Host:", MQTT_BROKER)
    print("[MQTT] Port:", MQTT_PORT)

    client = MQTTClient(
        client_id=("cura-" + DEVICE_ID).encode(),
        server=MQTT_BROKER,
        port=MQTT_PORT,
        user=MQTT_USERNAME.encode(),
        password=MQTT_PASSWORD.encode(),
        keepalive=KEEPALIVE_SECONDS
    )

    client.set_callback(handle_command)

    try:

        client.connect(
            timeout=MQTT_CONNECT_TIMEOUT_SECONDS
        )

        client.subscribe(
            COMMAND_TOPIC,
            qos=0
        )

    except Exception:
        close_mqtt(client)
        raise

    print("[MQTT] Connected successfully!")
    print("[MQTT] Publishing:", MQTT_TOPIC)
    print("[MQTT] Subscribed:", COMMAND_TOPIC)

    return client


# ==============================
# MAIN DEVICE LOOP
# ==============================

print("\n========== CURA IoT DEVICE ==========")

connect_wifi()

mqtt_client = None

last_publish_ms = None
last_outbound_ms = time.ticks_ms()
ping_sent_ms = None


while True:

    try:

        # --------------------------
        # WIFI RECONNECTION
        # --------------------------

        if not wlan.isconnected():

            print("[WiFi] Connection lost!")

            close_mqtt(mqtt_client)

            mqtt_client = None
            ping_sent_ms = None
            last_publish_ms = None

            connect_wifi()


        # --------------------------
        # MQTT RECONNECTION
        # --------------------------

        if mqtt_client is None:

            try:

                mqtt_client = connect_mqtt()

                last_outbound_ms = time.ticks_ms()
                ping_sent_ms = None

            except Exception as error:

                print("[MQTT] Connection failed:", error)

                time.sleep(RETRY_DELAY_SECONDS)
                continue


        # --------------------------
        # RECEIVE COMMANDS
        # --------------------------

        try:

            mqtt_client.check_msg()

        except Exception as error:

            print("[MQTT] Connection lost:", error)

            close_mqtt(mqtt_client)

            mqtt_client = None
            ping_sent_ms = None

            time.sleep(1)
            continue


        now = time.ticks_ms()


        # --------------------------
        # PING RESPONSE MONITORING
        # --------------------------

        if ping_sent_ms is not None:

            if mqtt_client.pingresp_received:

                ping_sent_ms = None

            elif time.ticks_diff(
                now, ping_sent_ms
            ) >= PING_RESPONSE_TIMEOUT_MS:

                print("[MQTT] PINGRESP timeout!")

                close_mqtt(mqtt_client)

                mqtt_client = None
                ping_sent_ms = None

                time.sleep(1)
                continue


        # --------------------------
        # SENSOR READING
        # --------------------------

        if (
            last_publish_ms is None or
            time.ticks_diff(
                now, last_publish_ms
            ) >= PUBLISH_INTERVAL_MS
        ):

            last_publish_ms = now

            try:

                sensor.measure()

                temperature = sensor.temperature()
                humidity = sensor.humidity()

            except Exception as error:

                print(
                    "[SENSOR] Reading failed:",
                    error
                )

            else:

                data = {

                    "device_id": DEVICE_ID,

                    "sensor": "DHT11",

                    "temperature_c": temperature,

                    "humidity_percent": humidity,

                    "uptime_ms": time.ticks_ms()

                }

                payload = ujson.dumps(data).encode()


                # ----------------------
                # MQTT PUBLISH
                # ----------------------

                try:

                    mqtt_client.publish(
                        MQTT_TOPIC,
                        payload,
                        qos=0
                    )

                    last_outbound_ms = time.ticks_ms()

                    print("\n========== CURA SENSOR DATA ==========")

                    print(
                        "Temperature:",
                        temperature,
                        "°C"
                    )

                    print(
                        "Humidity:",
                        humidity,
                        "%"
                    )

                    print(
                        "[MQTT] Telemetry published successfully!"
                    )

                    print("======================================")

                except Exception as error:

                    print("[MQTT] Publish failed:", error)

                    close_mqtt(mqtt_client)

                    mqtt_client = None
                    ping_sent_ms = None

                    time.sleep(1)
                    continue


        # --------------------------
        # MQTT KEEPALIVE
        # --------------------------

        now = time.ticks_ms()

        if (
            ping_sent_ms is None and
            time.ticks_diff(
                now, last_outbound_ms
            ) >= PING_INTERVAL_MS
        ):

            try:

                mqtt_client.ping()

                ping_sent_ms = time.ticks_ms()
                last_outbound_ms = ping_sent_ms

            except Exception as error:

                print("[MQTT] Ping failed:", error)

                close_mqtt(mqtt_client)

                mqtt_client = None
                ping_sent_ms = None

                time.sleep(1)
                continue


        time.sleep(0.2)


    except KeyboardInterrupt:

        print("\n[CURA] Device stopped.")

        close_mqtt(mqtt_client)

        mqtt_client = None

        break


    except Exception as error:

        print("[CURA] Unexpected error:", error)

        close_mqtt(mqtt_client)

        mqtt_client = None
        ping_sent_ms = None

        time.sleep(RETRY_DELAY_SECONDS)
