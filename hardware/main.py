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

# =====================================================
# DEVICE CONFIGURATION
# =====================================================

DEVICE_ID = "esp8266-001"

MQTT_TOPIC = (
    "cura/devices/" + DEVICE_ID + "/telemetry"
).encode()

COMMAND_TOPIC = (
    "cura/devices/" + DEVICE_ID + "/commands"
).encode()

# Existing DHT11 connection.
SENSOR_PIN = 2

# Relay 1: NodeMCU D2 / GPIO4.
RELAY_PIN = 4

# PWM output 1: NodeMCU D1 / GPIO5.
PWM_PIN = 5

# Most relay modules are active-low.
# Change to False if your relay module is active-high.
RELAY_ACTIVE_LOW = True

# Initial telemetry interval.
sampling_interval_ms = 5000

# Automatic turn-off duration in seconds.
auto_off_seconds = 0

# Relay state and timer.
relay_state = False
relay_off_deadline = None

# PWM state in percentage.
pwm_percentage = 0

# Network settings.
WIFI_CONNECT_TIMEOUT_MS = 20000
MQTT_CONNECT_TIMEOUT_SECONDS = 10
RETRY_DELAY_SECONDS = 5

# MQTT keepalive.
KEEPALIVE_SECONDS = 60
PING_INTERVAL_MS = 25000
PING_RESPONSE_TIMEOUT_MS = 15000

# Runtime state.
mqtt_client = None
last_publish_ms = None
last_outbound_ms = time.ticks_ms()
ping_sent_ms = None

sensor = dht.DHT11(machine.Pin(SENSOR_PIN))

wlan = network.WLAN(network.STA_IF)

# =====================================================
# HARDWARE INITIALIZATION
# =====================================================

relay_pin = machine.Pin(
    RELAY_PIN,
    machine.Pin.OUT
)

# Force relay OFF at boot.
relay_pin.value(
    1 if RELAY_ACTIVE_LOW else 0
)

pwm_output = machine.PWM(
    machine.Pin(PWM_PIN),
    freq=1000,
    duty=0
)


# =====================================================
# RELAY CONTROL
# =====================================================

def set_relay(state, duration_seconds=None):

    global relay_state
    global relay_off_deadline
    global auto_off_seconds

    relay_state = bool(state)

    if duration_seconds is not None:

        auto_off_seconds = max(
            0,
            int(duration_seconds)
        )

    if relay_state:

        relay_pin.value(
            0 if RELAY_ACTIVE_LOW else 1
        )

        if auto_off_seconds > 0:

            relay_off_deadline = time.ticks_add(
                time.ticks_ms(),
                auto_off_seconds * 1000
            )

        else:

            relay_off_deadline = None

        print(
            "[OUTPUT] Relay 1 ON"
        )

        if auto_off_seconds > 0:

            print(
                "[OUTPUT] Auto-off:",
                auto_off_seconds,
                "seconds"
            )

    else:

        relay_pin.value(
            1 if RELAY_ACTIVE_LOW else 0
        )

        relay_off_deadline = None

        print(
            "[OUTPUT] Relay 1 OFF"
        )


# =====================================================
# PWM CONTROL
# =====================================================

def set_pwm(value):

    global pwm_percentage

    value = float(value)

    value = max(
        0,
        min(100, value)
    )

    pwm_percentage = value

    duty = int(
        (value / 100) * 1023
    )

    pwm_output.duty(duty)

    print(
        "[OUTPUT] PWM intensity:",
        pwm_percentage,
        "%"
    )


# =====================================================
# AUTOMATIC TURN-OFF TIMER
# =====================================================

def check_auto_off():

    global relay_off_deadline

    if relay_off_deadline is None:
        return

    now = time.ticks_ms()

    if time.ticks_diff(
        now,
        relay_off_deadline
    ) >= 0:

        print(
            "[TIMER] Relay auto-off timer expired."
        )

        set_relay(False)


# =====================================================
# FAILSAFE
# =====================================================

def fail_safe_outputs_off():

    global relay_state
    global relay_off_deadline
    global pwm_percentage

    relay_state = False
    relay_off_deadline = None

    relay_pin.value(
        1 if RELAY_ACTIVE_LOW else 0
    )

    pwm_percentage = 0
    pwm_output.duty(0)

    print(
        "[FAILSAFE] All outputs switched OFF."
    )


# =====================================================
# COMMAND HANDLER
# =====================================================

def handle_command(topic, message):

    global sampling_interval_ms
    global auto_off_seconds
    global last_publish_ms
    global relay_off_deadline

    try:

        command = ujson.loads(
            message.decode()
        )

    except Exception as error:

        print(
            "[MQTT] Invalid command:",
            error
        )

        return

    if not isinstance(command, dict):

        print(
            "[MQTT] Command must be a JSON object."
        )

        return

    print(
        "[MQTT] Command received:",
        command
    )

    command_type = command.get("type")

    # ---------------------------------------------
    # RELAY OUTPUT
    # ---------------------------------------------

    if command_type == "output":

        output_id = command.get("outputId")

        if output_id != "relay_1":
            print("[MQTT] Unknown relay output.")
            return

        state = command.get("state")

        if not isinstance(state, bool):
            print("[MQTT] Invalid relay state.")
            return

        duration = command.get(
            "autoOffSeconds",
            auto_off_seconds
        )

        try:

            duration = int(duration)

        except Exception:

            print("[MQTT] Invalid auto-off duration.")
            return

        if duration < 0 or duration > 86400:
            print("[MQTT] Auto-off duration out of range.")
            return

        if state:

            set_relay(
                True,
                duration
            )

        else:

            set_relay(False)

        return

    # ---------------------------------------------
    # PWM OUTPUT
    # ---------------------------------------------

    if command_type == "pwm":

        output_id = command.get("outputId")

        if output_id != "pwm_1":
            print("[MQTT] Unknown PWM output.")
            return

        try:

            value = float(command.get("value"))

        except Exception:

            print("[MQTT] Invalid PWM value.")
            return

        if value < 0 or value > 100:
            print("[MQTT] PWM value out of range.")
            return

        set_pwm(value)

        return

    # ---------------------------------------------
    # SENSOR SAMPLING INTERVAL
    # ---------------------------------------------

    if command_type == "sampling_interval":

        try:

            seconds = int(
                command.get("seconds")
            )

        except Exception:

            print("[MQTT] Invalid sampling interval.")
            return

        if seconds < 1 or seconds > 3600:
            print("[MQTT] Sampling interval out of range.")
            return

        sampling_interval_ms = seconds * 1000

        last_publish_ms = None

        print(
            "[SENSOR] Sampling interval updated:",
            seconds,
            "seconds"
        )

        return

    # ---------------------------------------------
    # AUTO-OFF CONFIGURATION
    # ---------------------------------------------

    if command_type == "auto_off":

        output_id = command.get("outputId")

        if output_id != "relay_1":
            print("[MQTT] Unknown timer output.")
            return

        try:

            seconds = int(
                command.get("seconds")
            )

        except Exception:

            print("[MQTT] Invalid auto-off duration.")
            return

        if seconds < 0 or seconds > 86400:
            print("[MQTT] Auto-off duration out of range.")
            return

        auto_off_seconds = seconds

        if relay_state:

            if auto_off_seconds > 0:

                relay_off_deadline = time.ticks_add(
                    time.ticks_ms(),
                    auto_off_seconds * 1000
                )

            else:

                relay_off_deadline = None

        print(
            "[TIMER] Auto-off configuration updated:",
            auto_off_seconds,
            "seconds"
        )

        return

    print(
        "[MQTT] Unsupported command type:",
        command_type
    )


# =====================================================
# WIFI CONNECTION
# =====================================================

def connect_wifi():

    wlan.active(True)

    while not wlan.isconnected():

        print(
            "[WiFi] Connecting to:",
            WIFI_SSID
        )

        try:

            wlan.connect(
                WIFI_SSID,
                WIFI_PASSWORD
            )

        except Exception as error:

            print(
                "[WiFi] Connection request:",
                error
            )

        started_at = time.ticks_ms()

        while not wlan.isconnected():

            if time.ticks_diff(
                time.ticks_ms(),
                started_at
            ) >= WIFI_CONNECT_TIMEOUT_MS:

                print(
                    "[WiFi] Timeout. Retrying..."
                )

                try:
                    wlan.disconnect()
                except Exception:
                    pass

                break

            time.sleep(1)

        if not wlan.isconnected():

            time.sleep(
                RETRY_DELAY_SECONDS
            )

    print("[WiFi] Connected!")

    print(
        "[WiFi] IP:",
        wlan.ifconfig()[0]
    )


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

        sock = getattr(
            client,
            "sock",
            None
        )

        if sock:
            sock.close()

    except Exception:
        pass


def connect_mqtt():

    print("[MQTT] Connecting to broker...")

    print(
        "[MQTT] Host:",
        MQTT_BROKER
    )

    print(
        "[MQTT] Port:",
        MQTT_PORT
    )

    client = MQTTClient(
        client_id=(
            "cura-" + DEVICE_ID
        ).encode(),

        server=MQTT_BROKER,

        port=MQTT_PORT,

        user=MQTT_USERNAME.encode(),

        password=MQTT_PASSWORD.encode(),

        keepalive=KEEPALIVE_SECONDS
    )

    client.set_callback(
        handle_command
    )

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

    print(
        "[MQTT] Connected successfully!"
    )

    print(
        "[MQTT] Publishing:",
        MQTT_TOPIC
    )

    print(
        "[MQTT] Subscribed:",
        COMMAND_TOPIC
    )

    return client


# =====================================================
# SENSOR TELEMETRY
# =====================================================

def publish_telemetry(client):

    global last_outbound_ms

    try:

        sensor.measure()

        temperature = sensor.temperature()
        humidity = sensor.humidity()

    except Exception as error:

        print(
            "[SENSOR] Reading failed:",
            error
        )

        return False

    data = {
        "device_id": DEVICE_ID,

        "device_name": "CURA ESP8266",

        "sensor": "DHT11",

        "temperature_c": temperature,

        "humidity_percent": humidity,

        "outputs": {
            "relay_1": relay_state
        },

        "pwm_outputs": {
            "pwm_1": pwm_percentage
        },

        "sampling_interval_seconds": (
            sampling_interval_ms // 1000
        ),

        "auto_off_seconds": auto_off_seconds,

        "uptime_ms": time.ticks_ms()
    }

    payload = ujson.dumps(data).encode()

    try:

        client.publish(
            MQTT_TOPIC,
            payload,
            qos=0
        )

        last_outbound_ms = time.ticks_ms()

        print(
            "\n========== CURA SENSOR DATA =========="
        )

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
            "Relay 1:",
            "ON" if relay_state else "OFF"
        )

        print(
            "PWM 1:",
            pwm_percentage,
            "%"
        )

        print(
            "Sampling interval:",
            sampling_interval_ms // 1000,
            "seconds"
        )

        print(
            "[MQTT] Telemetry published successfully!"
        )

        print(
            "======================================"
        )

        return True

    except Exception as error:

        print(
            "[MQTT] Publish failed:",
            error
        )

        raise


# =====================================================
# MAIN DEVICE LOOP
# =====================================================

print(
    "\n========== CURA IoT DEVICE =========="
)

print(
    "[CURA] Device ID:",
    DEVICE_ID
)

fail_safe_outputs_off()

connect_wifi()


while True:

    try:

        # -----------------------------------------
        # WIFI RECONNECTION
        # -----------------------------------------

        if not wlan.isconnected():

            print(
                "[WiFi] Connection lost!"
            )

            fail_safe_outputs_off()

            close_mqtt(mqtt_client)

            mqtt_client = None
            ping_sent_ms = None
            last_publish_ms = None

            connect_wifi()


        # -----------------------------------------
        # MQTT RECONNECTION
        # -----------------------------------------

        if mqtt_client is None:

            try:

                mqtt_client = connect_mqtt()

                last_outbound_ms = time.ticks_ms()

                ping_sent_ms = None

                last_publish_ms = None

            except Exception as error:

                print(
                    "[MQTT] Connection failed:",
                    error
                )

                time.sleep(
                    RETRY_DELAY_SECONDS
                )

                continue


        # -----------------------------------------
        # RECEIVE COMMANDS
        # -----------------------------------------

        try:

            mqtt_client.check_msg()

        except Exception as error:

            print(
                "[MQTT] Connection lost:",
                error
            )

            fail_safe_outputs_off()

            close_mqtt(mqtt_client)

            mqtt_client = None
            ping_sent_ms = None

            time.sleep(1)

            continue


        now = time.ticks_ms()


        # -----------------------------------------
        # AUTO-OFF TIMER
        # -----------------------------------------

        check_auto_off()


        # -----------------------------------------
        # PING RESPONSE MONITORING
        # -----------------------------------------

        if ping_sent_ms is not None:

            if mqtt_client.pingresp_received:

                ping_sent_ms = None

            elif time.ticks_diff(
                now,
                ping_sent_ms
            ) >= PING_RESPONSE_TIMEOUT_MS:

                print(
                    "[MQTT] PINGRESP timeout!"
                )

                fail_safe_outputs_off()

                close_mqtt(mqtt_client)

                mqtt_client = None
                ping_sent_ms = None

                time.sleep(1)

                continue


        # -----------------------------------------
        # SENSOR READING AND TELEMETRY
        # -----------------------------------------

        if (
            last_publish_ms is None or
            time.ticks_diff(
                now,
                last_publish_ms
            ) >= sampling_interval_ms
        ):

            last_publish_ms = now

            try:

                publish_telemetry(
                    mqtt_client
                )

            except Exception:

                fail_safe_outputs_off()

                close_mqtt(mqtt_client)

                mqtt_client = None
                ping_sent_ms = None

                time.sleep(1)

                continue


        # -----------------------------------------
        # MQTT KEEPALIVE
        # -----------------------------------------

        now = time.ticks_ms()

        if (
            ping_sent_ms is None and
            time.ticks_diff(
                now,
                last_outbound_ms
            ) >= PING_INTERVAL_MS
        ):

            try:

                mqtt_client.ping()

                ping_sent_ms = time.ticks_ms()

                last_outbound_ms = ping_sent_ms

            except Exception as error:

                print(
                    "[MQTT] Ping failed:",
                    error
                )

                fail_safe_outputs_off()

                close_mqtt(mqtt_client)

                mqtt_client = None
                ping_sent_ms = None

                time.sleep(1)

                continue


        time.sleep(0.2)


    except KeyboardInterrupt:

        print(
            "\n[CURA] Device stopped."
        )

        fail_safe_outputs_off()

        close_mqtt(mqtt_client)

        mqtt_client = None

        break


    except Exception as error:

        print(
            "[CURA] Unexpected error:",
            error
        )

        fail_safe_outputs_off()

        close_mqtt(mqtt_client)

        mqtt_client = None
        ping_sent_ms = None

        time.sleep(
            RETRY_DELAY_SECONDS
        )