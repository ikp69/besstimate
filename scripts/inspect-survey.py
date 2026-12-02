import mysql.connector, json

conn = mysql.connector.connect(
    host='localhost',
    port=3306,
    user='root',
    password='Lithon@123',
    database='besstimate'
)
cur = conn.cursor(dictionary=True)
cur.execute("SELECT survey_data FROM surveys WHERE id = %s", ('srv-15332110202601',))
row = cur.fetchone()
conn.close()

if row and row['survey_data']:
    data = json.loads(row['survey_data'])
    print("Keys:", list(data.keys()))
    for k in ['bess', 'sizing', 'activeScenario', 'solar', 'assumptions', 'load']:
        if k in data:
            print(f"--- {k} ---")
            print(json.dumps(data[k], indent=2))
