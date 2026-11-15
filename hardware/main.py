
import machine
import dht
import time

# Initialize DHT11 sensor on GPIO2 (D4)
sensor = dht.DHT11(machine.Pin(2))

while True:
    try:
        sensor.measure()

        temperature = sensor.temperature()
        humidity = sensor.humidity()

        print("----------------------")
        print("Temperature:", temperature, "°C")
        print("Humidity:", humidity, "%")
        print("----------------------")

    except OSError as e:
        print("Failed to read sensor:", e)

    time.sleep(2)
