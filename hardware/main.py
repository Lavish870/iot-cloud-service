
import machine
import network
import dht
import time
import ujson
import ota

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

OTA_STATUS_TOPIC = (
    "cura/devices/" + DEVICE_ID + "/ota/status"
).encode()


# Hardware connections
SENSOR_PIN = 2
RELAY_PIN = 4
PWM_PIN = 5

RELAY_ACTIVE_LOW = True

sampling_interval_ms = 5000
auto_off_seconds = 0

relay_state = False
relay_off_deadline = None

pwm_percentage = 0


# Network configuration
WIFI_CONNECT_TIMEOUT_MS = 20000
MQTT_CONNECT_TIMEOUT_SECONDS = 10
RETRY_DELAY_SECONDS = 5

KEEPALIVE_SECONDS = 60
PING_INTERVAL_MS = 25000
PING_RESPONSE_TIMEOUT_MS = 15000


# OTA configuration
OTA_REPORT_RETRY_INTERVAL_MS = 15000
TRIAL_HEALTH_TIMEOUT_MS = 60000

last_ota_report_ms = None
last_ota_failure_report_ms = None

trial_start_ms = (
    time.ticks_ms()
    if ota.get_trial_deployment()
    else None
)


# Runtime state
mqtt_client = None

last_publish_ms = None
last_outbound_ms = time.ticks_ms()
ping_sent_ms = None


sensor = dht.DHT11(
    machine.Pin(SENSOR_PIN)
)

wlan = network.WLAN(
    network.STA_IF
)


# =====================================================
# RECOVER OTA TRANSFER AFTER DEVICE RESTART
# =====================================================

try:

    OTA_RECOVERY_STATUS = ota.recover_transfer()

    print(
        "[OTA] Startup recovery:",
        OTA_RECOVERY_STATUS
    )

except Exception as error:

    OTA_RECOVERY_STATUS = {
        "status": "recovery_error"
    }

    print(
        "[OTA] Startup recovery failed:",
        error
    )


# =====================================================
# HARDWARE INITIALIZATION
# =====================================================

relay_pin = machine.Pin(
    RELAY_PIN,
    machine.Pin.OUT
)

relay_pin.value(
    1 if RELAY_ACTIVE_LOW else 0
)

pwm_output = machine.PWM(
    machine.Pin(PWM_PIN),
    freq=1000,
    duty=0
)


# =====================================================
# OTA STATUS REPORTING
# =====================================================

def publish_ota_status(status, deployment_id, **extra):

    global last_outbound_ms

    if mqtt_client is None:
        raise OSError(
            "MQTT client is unavailable."
        )

    payload = {
        "deploymentId": deployment_id,
        "status": status
    }

    payload.update(extra)

    mqtt_client.publish(
        OTA_STATUS_TOPIC,
        ujson.dumps(payload).encode(),
        qos=1
    )

    last_outbound_ms = time.ticks_ms()

    print(
        "[OTA] Status reported:",
        status
    )


# =====================================================
# DEVICE READY HANDSHAKE
# =====================================================

def publish_device_ready(client):

    global last_outbound_ms

    # Do not announce an ordinary ready state while a new
    # firmware trial is running. Wait for the health check.
    if ota.get_trial_deployment():

        print(
            "[OTA] Trial firmware running. Waiting for health check."
        )

        return False

    # Pending success report takes priority.
    success_report = ota.get_pending_report()

    if success_report:

        print(
            "[OTA] Pending success report takes priority."
        )

        publish_pending_ota_report(
            client,
            force=True
        )

        return True

    # Pending failure report also takes priority.
    failure_report = ota.get_pending_failure_report()

    if failure_report:

        print(
            "[OTA] Pending rollback report takes priority."
        )

        publish_pending_ota_failure_report(
            client,
            force=True
        )

        return True

    state = ota.get_status()

    payload = {
        "status": "device_ready",
        "otaStatus": state.get("status", "idle")
    }

    # Partial transfer information.
    if state.get("status") == "downloading":

        payload["deploymentId"] = state.get(
            "deploymentId"
        )

        payload["nextChunk"] = state.get(
            "received_chunks",
            0
        )

        payload["receivedBytes"] = state.get(
            "received_bytes",
            0
        )

        payload["artifactSize"] = state.get(
            "artifact_size",
            0
        )

    # Verified firmware can be installed without
    # downloading the artifact again.
    elif state.get("status") == "verified":

        verified = ota.get_verified_deployment()

        if verified:

            payload["deploymentId"] = verified.get(
                "deploymentId"
            )

            payload["sha256"] = verified.get(
                "sha256"
            )

            payload["version"] = verified.get(
                "version"
            )

    client.publish(
        OTA_STATUS_TOPIC,
        ujson.dumps(payload).encode(),
        qos=1
    )

    last_outbound_ms = time.ticks_ms()

    print(
        "[OTA] Device-ready handshake sent:",
        payload
    )

    return True


# =====================================================
# OTA SUCCESS REPORT
# =====================================================

def publish_pending_ota_report(client, force=False):

    global last_ota_report_ms
    global last_outbound_ms

    report = ota.get_pending_report()

    if not report:
        return False

    now = time.ticks_ms()

    if (
        not force and
        last_ota_report_ms is not None and
        time.ticks_diff(
            now,
            last_ota_report_ms
        ) < OTA_REPORT_RETRY_INTERVAL_MS
    ):
        return False

    payload = {
        "deploymentId": report["deploymentId"],
        "status": "succeeded",
        "version": report["version"],
        "sha256": report.get("sha256", "")
    }

    client.publish(
        OTA_STATUS_TOPIC,
        ujson.dumps(payload).encode(),
        qos=1
    )

    last_ota_report_ms = time.ticks_ms()
    last_outbound_ms = last_ota_report_ms

    print(
        "[OTA] Success report sent:",
        report["deploymentId"]
    )

    # Report remains on flash until ota_ack arrives.
    return True


# =====================================================
# OTA FAILURE REPORT
# =====================================================

def publish_pending_ota_failure_report(
    client,
    force=False
):

    global last_ota_failure_report_ms
    global last_outbound_ms

    report = ota.get_pending_failure_report()

    if not report:
        return False

    now = time.ticks_ms()

    if (
        not force and
        last_ota_failure_report_ms is not None and
        time.ticks_diff(
            now,
            last_ota_failure_report_ms
        ) < OTA_REPORT_RETRY_INTERVAL_MS
    ):
        return False

    payload = {
        "deploymentId": report["deploymentId"],
        "status": "failed",
        "version": report.get("version", "unknown"),
        "message": report.get(
            "message",
            "OTA firmware rollback completed."
        )
    }

    client.publish(
        OTA_STATUS_TOPIC,
        ujson.dumps(payload).encode(),
        qos=1
    )

    last_ota_failure_report_ms = time.ticks_ms()
    last_outbound_ms = last_ota_failure_report_ms

    print(
        "[OTA] Failure report sent:",
        report["deploymentId"]
    )

    # Report remains on flash until ota_failure_ack.
    return True


# =====================================================
# OTA TRIAL HEALTH CHECK
# =====================================================

def confirm_trial_update():

    global trial_start_ms

    manifest = ota.get_trial_deployment()

    if not manifest:
        return False

    try:

        # A successful sensor read and MQTT telemetry
        # publish are the initial application health checks.
        print(
            "[OTA] Application health check passed."
        )

        report = ota.confirm_update()

        if not report:
            return False

        print(
            "[OTA] Firmware trial confirmed:",
            report["version"]
        )

        trial_start_ms = None

        publish_pending_ota_report(
            mqtt_client,
            force=True
        )

        return True

    except Exception as error:

        print(
            "[OTA] Trial confirmation failed:",
            error
        )

        return False


def check_trial_timeout():

    if trial_start_ms is None:
        return

    if not ota.get_trial_deployment():
        return

    elapsed = time.ticks_diff(
        time.ticks_ms(),
        trial_start_ms
    )

    if elapsed >= TRIAL_HEALTH_TIMEOUT_MS:

        print(
            "[OTA] Trial health check timed out."
        )

        print(
            "[OTA] Restarting for another trial attempt."
        )

        machine.reset()


# =====================================================
# OTA COMMAND HANDLER
# =====================================================

def handle_ota_command(command):

    command_type = command.get("type")
    deployment_id = command.get("deploymentId")

    print(
        "[OTA] Command received:",
        command_type
    )

    try:

        # ---------------------------------------------
        # START TRANSFER
        # ---------------------------------------------
        # ---------------------------------------------
        # REPORT CURRENT OTA STATE
        # ---------------------------------------------

        if command_type == "ota_status_request":

            publish_device_ready(
                mqtt_client
            )

            return

        if command_type == "ota_start":

            result = ota.start_update(
                command
            )

            print(
                "[OTA] Transfer initialized:",
                result
            )

            publish_ota_status(
                "ready_for_chunks",
                deployment_id
            )

            return


        # ---------------------------------------------
        # RECEIVE FIRMWARE CHUNK
        # ---------------------------------------------

        if command_type == "ota_chunk":

            chunk_index = command.get("index")

            ota.write_chunk(
                chunk_index,
                command.get("data"),
                deployment_id
            )

            publish_ota_status(
                "chunk_received",
                deployment_id,
                chunkIndex=chunk_index
            )

            return


        # ---------------------------------------------
        # VERIFY FIRMWARE
        # ---------------------------------------------

        if command_type == "ota_verify":

            ota.verify_update(
                deployment_id
            )

            verified = ota.get_verified_deployment()

            if not verified:
                raise ValueError(
                    "Verified firmware metadata is missing."
                )

            publish_ota_status(
                "verified",
                deployment_id,
                sha256=verified["sha256"]
            )

            print(
                "[OTA] Firmware verification completed."
            )

            return


        # ---------------------------------------------
        # INSTALL FIRMWARE
        # ---------------------------------------------

        if command_type == "ota_install":

            publish_ota_status(
                "installing",
                deployment_id
            )

            result = ota.install_verified(
                deployment_id
            )

            if not result.get("success"):
                raise ValueError(
                    "Firmware installation failed."
                )

            publish_ota_status(
                "rebooting",
                deployment_id
            )

            print(
                "[OTA] Restarting for new firmware."
            )

            time.sleep(1)

            machine.reset()

            return


        # ---------------------------------------------
        # SUCCESS ACKNOWLEDGEMENT
        # ---------------------------------------------

        if command_type == "ota_ack":

            acknowledged = ota.acknowledge_report(
                deployment_id
            )

            if acknowledged:

                print(
                    "[OTA] Success report acknowledged."
                )

            else:

                print(
                    "[OTA] No matching success report."
                )

            return


        # ---------------------------------------------
        # FAILURE ACKNOWLEDGEMENT
        # ---------------------------------------------

        if command_type == "ota_failure_ack":

            acknowledged = ota.acknowledge_failure_report(
                deployment_id
            )

            if acknowledged:

                print(
                    "[OTA] Failure report acknowledged."
                )

            else:

                print(
                    "[OTA] No matching failure report."
                )

            return


        print(
            "[OTA] Unsupported OTA command:",
            command_type
        )


    except Exception as error:

        print(
            "[OTA] Command failed:",
            error
        )

        # Abort an incomplete transfer when possible.
        if command_type in (
            "ota_start",
            "ota_chunk",
            "ota_verify"
        ):

            try:
                ota.abort_update()
            except Exception:
                pass

        if deployment_id:

            try:

                publish_ota_status(
                    "failed",
                    deployment_id,
                    message=str(error)[:200]
                )

            except Exception as report_error:

                print(
                    "[OTA] Failure report could not be sent:",
                    report_error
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
# MQTT COMMAND HANDLER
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
    # OTA COMMANDS
    # ---------------------------------------------

    if command_type in (
        "ota_start",
        "ota_chunk",
        "ota_verify",
        "ota_install",
        "ota_ack",
        "ota_failure_ack",
        "ota_status_request"
    ):

        handle_ota_command(command)

        return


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
            set_relay(True, duration)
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
            seconds = int(command.get("seconds"))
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
            seconds = int(command.get("seconds"))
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

            check_trial_timeout()

            time.sleep(1)

        if not wlan.isconnected():

            check_trial_timeout()

            time.sleep(
                RETRY_DELAY_SECONDS
            )

    print(
        "[WiFi] Connected!"
    )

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

    print(
        "[MQTT] Connecting to broker..."
    )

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
            qos=1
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

    print(
        "[MQTT] OTA status:",
        OTA_STATUS_TOPIC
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

    payload = ujson.dumps(
        data
    ).encode()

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

print(
    "[CURA] Application version:",
    ota.get_application_version()
)

if ota.get_trial_deployment():

    print(
        "[OTA] Device is running trial firmware."
    )

if ota.get_pending_failure_report():

    print(
        "[OTA] Previous rollback report is pending."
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

                # Announce current device/OTA state.
                # This is deliberately after subscription.
                publish_device_ready(
                    mqtt_client
                )

            except Exception as error:

                print(
                    "[MQTT] Connection failed:",
                    error
                )

                check_trial_timeout()

                close_mqtt(mqtt_client)

                mqtt_client = None

                time.sleep(
                    RETRY_DELAY_SECONDS
                )

                continue


        # -----------------------------------------
        # RECEIVE MQTT COMMANDS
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
        # SUCCESS REPORT RETRY
        # -----------------------------------------

        if ota.get_pending_report():

            try:

                publish_pending_ota_report(
                    mqtt_client
                )

            except Exception as error:

                print(
                    "[OTA] Success report retry failed:",
                    error
                )


        # -----------------------------------------
        # FAILURE REPORT RETRY
        # -----------------------------------------

        if ota.get_pending_failure_report():

            try:

                publish_pending_ota_failure_report(
                    mqtt_client
                )

            except Exception as error:

                print(
                    "[OTA] Failure report retry failed:",
                    error
                )


        # -----------------------------------------
        # TRIAL BOOT HEALTH MONITOR
        # -----------------------------------------

        check_trial_timeout()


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

                telemetry_success = publish_telemetry(
                    mqtt_client
                )

                # Confirm trial firmware only after
                # sensor measurement and MQTT publish.
                if (
                    telemetry_success and
                    ota.get_trial_deployment()
                ):

                    confirm_trial_update()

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

        check_trial_timeout()

        time.sleep(
            RETRY_DELAY_SECONDS
        )
