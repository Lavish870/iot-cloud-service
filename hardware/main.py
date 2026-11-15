# main.py -- Read DHT11 on ESP8266 NodeMCU and publish to Mosquitto MQTT
import time
import ujson
from machine import Pin
import dht
from umqtt.simple import MQTTClient

# =============================================================================
# CONFIGURATION
# =============================================================================
# On ESP8266 NodeMCU, board pin D1 corresponds to GPIO 5
DHT_PIN = 5

# Your PC's local Wi-Fi IP address running Mosquitto (NOT 127.0.0.1 or localhost)
MQTT_BROKER = "192.168.18.8"
MQTT_PORT = 1883
MQTT_TOPIC = b"sensor/readings"
CLIENT_ID = "esp8266-dht11-node"

# Reading interval in seconds (DHT11 needs at least 1-2 seconds between readings)
PUBLISH_INTERVAL = 3

# =============================================================================
# INITIALIZE HARDWARE
# =============================================================================
print("[SETUP] Initializing DHT11 on Pin D1 (GPIO 5)...")
sensor = dht.DHT11(Pin(DHT_PIN))


def connect_mqtt():
    """Connect to the Mosquitto broker on the laptop."""
    print("[MQTT] Connecting to broker at {}:{}...".format(MQTT_BROKER, MQTT_PORT))
    client = MQTTClient(CLIENT_ID, MQTT_BROKER, port=MQTT_PORT, keepalive=60)
    client.connect()
    print("[MQTT] Successfully connected to Mosquitto broker!")
    return client


def main():
    # Connect to Mosquitto broker
    try:
        client = connect_mqtt()
    except Exception as err:
        print("[MQTT ERROR] Failed to connect to broker:", err)
        print("Tip: Check that Mosquitto is running on your PC and listening on your local Wi-Fi IP.")
        return

    print("[START] Publishing live DHT11 readings to topic: sensor/readings")
    print("Press Ctrl+C in the PyMakr REPL terminal to stop.\n")

    count = 1

    while True:
        try:
            # 1. Take a physical reading from DHT11
            sensor.measure()
            temp = sensor.temperature()
            hum = sensor.humidity()

            # 2. Format JSON matching FastAPI backend schema
            payload = {
                "temperature": float(temp),
                "humidity": float(hum),
                "is_simulated": False,
                "source": "DHT11 Sensor (Hardware)",
            }
            json_payload = ujson.dumps(payload)

            # 3. Publish to topic sensor/readings
            client.publish(MQTT_TOPIC, json_payload)
            print("[{:03d}] [REAL HARDWARE] Published -> Temp: {} C | Humidity: {} %".format(
                count, temp, hum
            ))
            count += 1

        except OSError as err:
            # DHT11 sensors occasionally timeout or have a loose jumper wire
            print("[DHT11 WARN] Sensor read timeout or checksum error:", err)
        except Exception as err:
            print("[ERROR] Error publishing message:", err)
            # Reconnect if MQTT socket was interrupted
            try:
                time.sleep(2)
                client = connect_mqtt()
            except Exception:
                pass

        time.sleep(PUBLISH_INTERVAL)


if __name__ == "__main__":
    main()