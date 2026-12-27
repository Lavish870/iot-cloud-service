import gc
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
    MQTT_PASSWORD,
)


# =====================================================
# CURA DEVICE CONFIGURATION
# =====================================================

DEVICE_ID = "esp8266-001"
DEVICE_NAME = "CURA ESP8266"

MQTT_TOPIC = ("cura/devices/" + DEVICE_ID + "/telemetry").encode()
COMMAND_TOPIC = ("cura/devices/" + DEVICE_ID + "/commands").encode()

# NodeMCU pins:
# D4 / GPIO2  -> DHT11 DATA
# D0 / GPIO16 -> Built-in LED (active LOW on this board)
DHT_PIN = 2
BUILTIN_LED_PIN = 16

SAMPLE_INTERVAL_SECONDS = 5
SAMPLE_INTERVAL_MS = SAMPLE_INTERVAL_SECONDS * 1000

WIFI_CONNECT_TIMEOUT_MS = 20000
MQTT_CONNECT_TIMEOUT_SECONDS = 10
RETRY_DELAY_SECONDS = 5

MQTT_KEEPALIVE_SECONDS = 60
MQTT_PING_INTERVAL_MS = 25000
MQTT_PING_RESPONSE_TIMEOUT_MS = 15000


# =====================================================
# HARDWARE INITIALIZATION
# =====================================================

sensor = dht.DHT11(machine.Pin(DHT_PIN))

builtin_led_pin = machine.Pin(
    BUILTIN_LED_PIN,
    machine.Pin.OUT,
)

# The board's built-in LED is active LOW: 1 = OFF, 0 = ON.
builtin_led_state = False
builtin_led_pin.value(1)

wlan = network.WLAN(network.STA_IF)

mqtt_client = None
last_publish_ms = None
last_outbound_ms = time.ticks_ms()
ping_sent_ms = None


# =====================================================
# BUILT-IN LED CONTROL
# =====================================================

def set_builtin_led(state):
    global builtin_led_state

    builtin_led_state = bool(state)
    builtin_led_pin.value(0 if builtin_led_state else 1)

    print(
        "[OUTPUT] Built-in LED:",
        "ON" if builtin_led_state else "OFF",
    )


def fail_safe_outputs_off():
    # Keep the board's LED in a known safe state after disconnects.
    set_builtin_led(False)


# =====================================================
# MQTT COMMAND HANDLER
# =====================================================

def handle_command(topic, message):
    try:
        command = ujson.loads(message.decode())
    except Exception as error:
        print("[MQTT] Invalid command:", error)
        return

    if not isinstance(command, dict):
        print("[MQTT] Command must be a JSON object.")
        return

    command_type = command.get("type")

    if command_type == "output":
        output_id = command.get("outputId")
        state = command.get("state")

        if output_id != "led_builtin":
            print("[MQTT] Unsupported output:", output_id)
            return

        if not isinstance(state, bool):
            print("[MQTT] LED state must be true or false.")
            return

        set_builtin_led(state)
        return

    if command_type == "sampling_interval":
        global SAMPLE_INTERVAL_SECONDS
        global SAMPLE_INTERVAL_MS
        global last_publish_ms

        try:
            seconds = int(command.get("seconds"))
        except Exception:
            print("[SENSOR] Invalid sampling interval.")
            return

        if seconds < 1 or seconds > 3600:
            print("[SENSOR] Sampling interval must be 1–3600 seconds.")
            return

        SAMPLE_INTERVAL_SECONDS = seconds
        SAMPLE_INTERVAL_MS = seconds * 1000
        last_publish_ms = None

        print("[SENSOR] Sampling interval:", seconds, "seconds")
        return

    print("[MQTT] Unsupported command type:", command_type)


# =====================================================
# WI-FI CONNECTION
# =====================================================

def connect_wifi():
    wlan.active(True)

    while not wlan.isconnected():
        print("[WiFi] Connecting to:", WIFI_SSID)

        try:
            wlan.connect(WIFI_SSID, WIFI_PASSWORD)
        except Exception as error:
            print("[WiFi] Connection request failed:", error)

        started_at = time.ticks_ms()

        while not wlan.isconnected():
            elapsed = time.ticks_diff(time.ticks_ms(), started_at)

            if elapsed >= WIFI_CONNECT_TIMEOUT_MS:
                print("[WiFi] Connection timeout. Retrying...")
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


# =====================================================
# MQTT CONNECTION HELPERS
# =====================================================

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


def connect_mqtt():
    gc.collect()

    print("[MQTT] Connecting to broker...")
    print("[MQTT] Host:", MQTT_BROKER)
    print("[MQTT] Port:", MQTT_PORT)

    mqtt_user = MQTT_USERNAME.encode() if MQTT_USERNAME else None
    mqtt_password = MQTT_PASSWORD.encode() if MQTT_PASSWORD else None

    client = MQTTClient(
        client_id=("cura-" + DEVICE_ID).encode(),
        server=MQTT_BROKER,
        port=MQTT_PORT,
        user=mqtt_user,
        password=mqtt_password,
        keepalive=MQTT_KEEPALIVE_SECONDS,
    )

    client.set_callback(handle_command)

    try:
        client.connect(timeout=MQTT_CONNECT_TIMEOUT_SECONDS)
        client.subscribe(COMMAND_TOPIC, qos=1)
    except Exception:
        close_mqtt(client)
        raise

    print("[MQTT] Connected successfully!")
    print("[MQTT] Publishing:", MQTT_TOPIC)
    print("[MQTT] Subscribed:", COMMAND_TOPIC)

    return client


# =====================================================
# DHT11 TELEMETRY
# =====================================================

def publish_telemetry(client):
    global last_outbound_ms

    try:
        sensor.measure()
        temperature = sensor.temperature()
        humidity = sensor.humidity()
    except Exception as error:
        print("[SENSOR] DHT11 reading failed:", error)
        return False

    data = {
        "device_id": DEVICE_ID,
        "device_name": DEVICE_NAME,
        "sensor": "DHT11",
        "temperature_c": temperature,
        "humidity_percent": humidity,
        "outputs": {
            "led_builtin": builtin_led_state,
        },
        "sampling_interval_seconds": SAMPLE_INTERVAL_SECONDS,
        "uptime_ms": time.ticks_ms(),
    }

    try:
        payload = ujson.dumps(data).encode()
        client.publish(MQTT_TOPIC, payload, qos=0)
        last_outbound_ms = time.ticks_ms()

        print("\n========== CURA SENSOR DATA ==========")
        print("Temperature:", temperature, "°C")
        print("Humidity:", humidity, "%")
        print("Built-in LED:", "ON" if builtin_led_state else "OFF")
        print("Sampling interval:", SAMPLE_INTERVAL_SECONDS, "seconds")
        print("[MQTT] Telemetry published successfully!")
        print("======================================")

        return True

    except Exception as error:
        print("[MQTT] Telemetry publish failed:", error)
        raise


# =====================================================
# MAIN DEVICE LOOP
# =====================================================

print("\n========== CURA IoT DEVICE ==========")
print("[CURA] Device ID:", DEVICE_ID)
print("[CURA] Hardware: DHT11 + WiFi/MQTT + Built-in LED")
print("[CURA] DHT11 pin: D4 / GPIO2")
print("[CURA] Built-in LED pin: D0 / GPIO16")

fail_safe_outputs_off()
connect_wifi()

while True:
    try:
        # Reconnect Wi-Fi when the access point connection is lost.
        if not wlan.isconnected():
            print("[WiFi] Connection lost!")
            fail_safe_outputs_off()
            close_mqtt(mqtt_client)
            mqtt_client = None
            ping_sent_ms = None
            last_publish_ms = None
            connect_wifi()

        # Connect or reconnect to the MQTT broker.
        if mqtt_client is None:
            try:
                mqtt_client = connect_mqtt()
                last_outbound_ms = time.ticks_ms()
                ping_sent_ms = None
                last_publish_ms = None
            except Exception as error:
                print("[MQTT] Connection failed:", error)
                close_mqtt(mqtt_client)
                mqtt_client = None
                time.sleep(RETRY_DELAY_SECONDS)
                continue

        # Receive dashboard commands without blocking the sensor loop.
        try:
            mqtt_client.check_msg()
        except Exception as error:
            print("[MQTT] Connection lost:", error)
            fail_safe_outputs_off()
            close_mqtt(mqtt_client)
            mqtt_client = None
            ping_sent_ms = None
            last_publish_ms = None
            time.sleep(1)
            continue

        now = time.ticks_ms()

        # Publish DHT11 readings at the configured interval.
        if (
            last_publish_ms is None
            or time.ticks_diff(now, last_publish_ms) >= SAMPLE_INTERVAL_MS
        ):
            last_publish_ms = now

            try:
                publish_telemetry(mqtt_client)
            except Exception:
                fail_safe_outputs_off()
                close_mqtt(mqtt_client)
                mqtt_client = None
                ping_sent_ms = None
                time.sleep(1)
                continue

        # MQTT keepalive: send PING and wait for PINGRESP.
        now = time.ticks_ms()

        if ping_sent_ms is not None:
            if mqtt_client.pingresp_received:
                ping_sent_ms = None
            elif time.ticks_diff(now, ping_sent_ms) >= MQTT_PING_RESPONSE_TIMEOUT_MS:
                print("[MQTT] PINGRESP timeout. Reconnecting...")
                fail_safe_outputs_off()
                close_mqtt(mqtt_client)
                mqtt_client = None
                ping_sent_ms = None
                last_publish_ms = None
                time.sleep(1)
                continue

        if (
            ping_sent_ms is None
            and time.ticks_diff(now, last_outbound_ms) >= MQTT_PING_INTERVAL_MS
        ):
            try:
                mqtt_client.ping()
                ping_sent_ms = time.ticks_ms()
                last_outbound_ms = ping_sent_ms
            except Exception as error:
                print("[MQTT] Ping failed:", error)
                fail_safe_outputs_off()
                close_mqtt(mqtt_client)
                mqtt_client = None
                ping_sent_ms = None
                last_publish_ms = None
                time.sleep(1)
                continue

        time.sleep(0.2)

    except KeyboardInterrupt:
        print("\n[CURA] Device stopped by user.")
        fail_safe_outputs_off()
        close_mqtt(mqtt_client)
        mqtt_client = None
        break

    except Exception as error:
        print("[CURA] Unexpected error:", error)
        fail_safe_outputs_off()
        close_mqtt(mqtt_client)
        mqtt_client = None
        ping_sent_ms = None
        last_publish_ms = None
        time.sleep(RETRY_DELAY_SECONDS)