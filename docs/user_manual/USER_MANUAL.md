# คู่มือการใช้งาน · User Manual

## 1. ภาพรวมหน้าจอ

| ตำแหน่ง | ส่วน | หน้าที่ |
|---|---|---|
| แถบบน | **SIMULATION / HARDWARE** | สลับโหมด · ป้ายสีแสดงว่าข้อมูลที่เห็นเป็น "จำลอง" หรือ "จากเซนเซอร์จริง" |
| แถบบนขวา | **⛔ EMERGENCY STOP** (คีย์ลัด **Esc**) | ตัดสัญญาณ Servo ทันที (ล็อก ต้อง ARM ใหม่) |
| ซ้าย | **3-Axis Attitude Control** | Slider / ปุ่ม − + / ช่องกรอกองศา / Reset ของ Roll, Pitch, Yaw · แสดง **Target** และ **Actual** แยกกัน |
| ซ้ายล่าง | **Hardware Connection** | Scan, COM Port, Baud (ค่าเริ่มต้น 115200), Connect, สถานะ, ARM/DISARM, Calibration |
| กลาง | **3D Rig** | ชุดฮาร์ดแวร์ทั้งหมด: ฐาน, Servo Yaw/Pitch/Roll (MG996R), โครง U, CubeSat + MPU9250, breadboard + ESP32 #1, แบตเตอรี่/ไฟ Servo, ESP32 #2 + NRF24 (reserved) · ส่วนที่เคลื่อนที่หมุนตามลำดับ Yaw → Pitch → Roll · ทึบ = Actual, กรอบฟ้า = Target · ลากเมาส์หมุนกล้อง, ล้อเมาส์ซูม · ปุ่มใต้ภาพเปิด/ปิดชื่ออุปกรณ์, วงแหวน Gimbal, Target |
| ขวา | **Hardware · อุปกรณ์ที่ใช้** | สถานะ ESP32, MPU9250, Magnetometer, Servo 3 ตัว (มุม Servo + พัลส์ µs ที่สั่ง, ARMED/NOT CAL/E-STOP), ไฟ Servo (วัดไม่ได้ ไม่มีเซนเซอร์), ESP32 #2 (ยังไม่รองรับ) |
| กลางล่าง | **Telemetry Graphs / Serial Console** | Roll/Pitch/Yaw vs Time, Target vs Actual, เลือกช่วงเวลา, Pause, Clear |
| ขวา | **Sensor Monitor** | Accel, Gyro, Mag, Roll/Pitch/Yaw, สถานะ IMU/MAG/CAL/ARMED |
| ขวา | **Mission Control** | Rotate X/Y/Z, Full 3-Axis, Return Home, Stop All Motors, บันทึก CSV |

**Auto-apply**: เปิด = ปรับ slider แล้วสั่งทันที · ปิด = ตั้งค่า 3 แกนก่อน แล้วกด **APPLY ALL AXES** เพื่อสั่งหมุนพร้อมกัน

## 2. Simulation Mode (ไม่ต้องมีบอร์ด)

1. เปิดโปรแกรม (`python desktop/main.py`) → เริ่มที่ **SIMULATION**
2. เลื่อน slider **ROLL** เป็น 40° → โมเดลหมุนตามพร้อมวงแหวน Roll · ค่า `Actual(SIM)` ไล่ตาม `Target` ด้วยความเร็ว/ความเร่งจำกัด (เหมือน firmware)
3. ลอง PITCH −25°, YAW 70° · กด **HOME ALL** กลับ 0°
4. **Mission Control** → ตั้ง Start/End/Speed → **Full 3-Axis Rotation** → ดูกราฟ (Telemetry Graphs) เปลี่ยนตามเวลา
5. กด **● Record CSV** ก่อนเริ่ม mission → กด **■** เมื่อจบ → ไฟล์อยู่ใน `desktop/data/logs/` (เปิดดูด้วย **Plot CSV…**)

ใน Simulation ไม่มีข้อมูลเซนเซอร์ — แผง Sensor Monitor แสดง `--` พร้อมข้อความแจ้ง (ไม่แต่งค่าปลอม)
ตัวอย่างไฟล์ CSV: `desktop/data/samples/sample_simulation_run.csv` (คอลัมน์ `mode = SIM`)

## 3. Hardware Mode

### 3.1 เชื่อมต่อ
1. ต่อสายตาม [`docs/wiring_diagram`](../wiring_diagram/README.md), อัปโหลด firmware, **ปิด Serial Monitor**
2. กด **HARDWARE** → **Scan** → เลือก COM Port → Baud 115200 → **CONNECT**
3. โปรแกรมส่ง `PING` ตรวจสอบ → ถ้าบอร์ดตอบ `pong` สถานะเป็น **Connected** พร้อมชื่ออุปกรณ์ `ESP32-ADCS-MAIN` (ถ้าไม่ตอบใน 6 วินาที จะแสดง error และปิดพอร์ต)
4. ถ้า Sensor Monitor ขึ้น `IMU: FAIL` → ตรวจสาย SDA/SCL/3V3/GND ของ MPU9250

### 3.2 ลำดับความปลอดภัย (บังคับโดย firmware และโปรแกรม)
```
Connect → Servo Calibration (Confirm) → ARM SERVOS → สั่งหมุนได้
```
* ยังไม่ Connect / ยังไม่ Calibrate / ยังไม่ ARM → แผงควบคุมถูกล็อกพร้อมข้อความบอกสาเหตุ และ firmware ปฏิเสธคำสั่ง (`NACK`)
* ไม่มีข้อความจาก PC นาน 3 วินาที → Servo หยุดนิ่ง (`COMM_LOST`)
* **Emergency Stop** → ตัดสัญญาณ Servo (Servo ไม่ถูกจับตำแหน่ง ระวังโหลดตก) ต้อง ARM ใหม่
* **Stop All Motors** → หยุดนิ่งที่ตำแหน่งปัจจุบัน (ยังจับตำแหน่งอยู่)

### 3.3 ใช้งาน
1. **ARM SERVOS** → Servo เดินไปที่ตำแหน่ง Attitude 0° (ตำแหน่งกลางที่ Calibrate ไว้)
2. เลื่อน slider / Mission → ESP32 ขับ Servo จริง · MPU9250 ส่งมุมกลับ → โมเดล 3D แสดง **มุมที่วัดได้จริง** (ป้าย "HARDWARE · live IMU attitude")
3. กรอบฟ้า = Target ที่สั่ง · ความต่างระหว่าง Target กับ Actual คือความคลาดเคลื่อนของกลไกจริง

## 4. Calibration

### 4.1 Servo Calibration (ทำก่อนใช้งานครั้งแรก — ค่าจะถูกเก็บในแฟลชของ ESP32)
เปิด **Servo Calibration…** (ต้อง Connect ก่อน)

1. ถอดโหลดที่อาจชนออกก่อน, จ่ายไฟ Servo ภายนอก, ติ๊ก “ฉันเข้าใจว่า Servo จะขยับทันที”
2. **Offset** — เลื่อน *Test servo°* ของแต่ละแกนจนกลไกอยู่ในตำแหน่ง "0°" (ตรง/ระดับ) แล้วใส่ค่ามุม Servo นั้นลงช่อง Offset (ปกติใกล้ 90)
3. **Direction** — ถ้ากลไกหมุนกลับทิศกับที่สั่ง (+ แล้วหมุนไปทางลบ) ให้เปลี่ยนเป็น −1
4. **Min/Max pulse (µs)** — ค่าตั้งต้น 600–2400 · MG996R บางตัวใช้ 500–2500; ค่าที่ผิดทำให้ Servo ชนปลาย/ครางที่ปลายทาง
5. **Limit min/max** — มุมสูงสุดที่กลไกหมุนได้จริงเป็นองศา Attitude (MG996R หมุนจริง ≈ 120–180° ไม่ใช่ 360°) → ใช้ Limit ที่ปลอดภัยกว่าระยะกลไก
6. **Max speed / accel** — จำกัดความเร็ว (°/s) และความเร่ง (°/s²) เพื่อลดการกระชาก
7. กด **Send config** เพื่อทดสอบ → เมื่อพอใจกด **Confirm & Save** (บอร์ดบันทึกลงแฟลชและอนุญาตให้ ARM)

สูตร: `servo° = offset + dir × attitude°` และ `pulse = min_us + servo°/180 × (max_us − min_us)`
Servo ≠ Attitude โดยตรง — ต้องมี offset/direction เสมอ · การแก้ค่าโดยไม่กด Confirm จะทำให้สถานะ Calibration เป็น TODO และ DISARM Servo

### 4.2 MPU9250 Calibration
| ปุ่ม | ทำอย่างไร | ผลลัพธ์ |
|---|---|---|
| **Cal Gyro** | วางดาวเทียม **นิ่งสนิท** ~4 วินาที | หัก gyro bias |
| **Cal Mag** | ถือดาวเทียม/บอร์ดหมุนเป็นรูปเลข 8 ให้ครบทุกทิศ นาน 20 วินาที (**ห่างโลหะ/แม่เหล็ก/มอเตอร์**) | hard-iron offset + scale |
| **Set Zero** | หันดาวเทียมไปทิศที่ต้องการให้เป็น Yaw = 0 แล้วกด | ตั้งอ้างอิง Yaw (เก็บในแฟลช) |

ผลจะแสดงเป็นข้อความ `Board event: cal_done gyro/mag` ที่แถบสถานะ · ค่าเก็บในแฟลช ไม่ต้องทำซ้ำทุกครั้ง (ทำใหม่เมื่อย้ายที่/เปลี่ยนสภาพแวดล้อมแม่เหล็ก)

**ข้อจำกัดที่ต้องทราบ**
* MPU9250 วัดมุมตรง ๆ ไม่ได้ — คำนวณด้วย Mahony complementary filter (9-DOF) บนบอร์ด · Roll/Pitch มาจากแรงโน้มถ่วง, **Yaw มาจากแมกนีโตมิเตอร์** (ทิศเหนือแม่เหล็ก)
* โลหะ/แม่เหล็ก/มอเตอร์/สายไฟกระแสสูงใกล้ชิปรบกวน Yaw — ถ้าขนาดสนามเปลี่ยนเกิน 25% firmware จะ **ตัด Magnetometer ออกชั่วคราว** (แสดง `MAG: DISTURBED`) และ Yaw จะอาศัย gyro (ค่อย ๆ ลอยตามเวลา)
* ไม่ได้ Calibrate Accelerometer (scale/offset) — ความแม่นยำ Roll/Pitch ≈ ±1° ตามคุณภาพบอร์ด
* ขณะ Servo เร่ง/ชน แรงเร่งทำให้ Roll/Pitch คลาดชั่วคราว (firmware ตัด accel ออกเมื่อ |a| ≠ 1 g เกิน ±20%)

## 5. Mission Control
* **Rotate X/Y/Z Axis** — แกนที่เลือกวิ่งจาก Start → End (ซ้ำได้ด้วย Repeat: Start→End→Start…) แกนอื่นคงเดิม
* **Full 3-Axis Rotation** — ทั้ง 3 แกนวิ่งพร้อมกันจากเวกเตอร์ Start ไป End และถึงเป้าพร้อมกัน
* **Return to Home** — กลับ 0°/0°/0° · **Stop All Motors** — หยุดภารกิจ + หยุดมอเตอร์
* Speed ถูกจำกัดไม่เกิน Max speed (Simulation: 60°/s, Hardware: ค่าที่ Calibrate ไว้)
* Mission ใช้ได้ทั้งสองโหมด ใช้ trajectory เดียวกัน · ในโหมด Hardware จะถูกยกเลิกอัตโนมัติถ้าบอร์ดไม่พร้อม

### รูปแบบ CSV
`t_s, mode, mission, target_{roll,pitch,yaw}, actual_{roll,pitch,yaw}, err_{roll,pitch,yaw}, acc_{x,y,z}_g, gyr_{x,y,z}_dps, mag_{x,y,z}_uT, status`
`mode` = `SIM` (จำลอง) หรือ `HW` (วัดจริง) — คอลัมน์เซนเซอร์ว่างเมื่อเป็น SIM · บรรทัดแรกที่ขึ้นต้นด้วย `#` เป็นคำอธิบาย

## 6. โปรโตคอลสื่อสาร (JSON + `\n`)

PC → ESP32: `{"type":"command","cmd":"SET_ANGLE","seq":12,"roll":30,"pitch":45,"yaw":90}`
ESP32 → PC: `{"type":"ack","seq":12,"cmd":"SET_ANGLE","ok":true}` หรือ `{"type":"nack",...,"err":"NOT_ARMED"}`
Telemetry: `{"type":"telemetry","t":1234,"roll":29.5,"pitch":44.8,"yaw":89.2,"status":"OK","target":[..],"acc":[..],"gyr":[..],"mag":[..],"armed":true,"cal_servo":true,"cal_imu":true,"imu_ok":true,"mag_ok":true}`

| `cmd` | พารามิเตอร์ | ตอบกลับ |
|---|---|---|
| `PING` | – | `pong` (device, fw, imu_ok) |
| `SET_ANGLE` | roll / pitch / yaw (ส่งบางแกนได้) | ack/nack — ต้อง cal + ARM |
| `HOME` | – | ack/nack |
| `STOP` | `emergency:true` = ตัดสัญญาณ + latch | ack |
| `GET_TELEMETRY` | – | telemetry |
| `CALIBRATE` | `what`: gyro / mag / zero / clear / cancel | ack + event `cal_done` |
| `ARM` / `DISARM` | – | ack/nack |
| `GET_CONFIG` / `SET_CONFIG` | axes[], max_speed, max_accel, confirm | config / ack |
| `SERVO_TEST` | axis 0-2, deg 0-180 | ack (ใช้ตอน Calibrate) |
| `STREAM` | hz 0–50 | ack |

ความผิดพลาด: JSON เสีย → `nack BAD_JSON` · โปรแกรมตรวจ JSON/ช่วงค่าของข้อมูลที่รับ (ทิ้งเฟรมเสียและนับ `bad`) · ทุกคำสั่งมี `seq` → ถ้าไม่ได้ ACK ใน 0.6 วินาที ส่งซ้ำสูงสุด 2 ครั้ง แล้วแจ้ง Timeout · PING ทุก 1 วินาทีเป็น keep-alive (ถ้าบอร์ดเงียบ >3 วินาทีโปรแกรมเตือน และ firmware ตัดเข้า hold)

## 7. แก้ปัญหา
| อาการ | สาเหตุ / วิธีแก้ |
|---|---|
| ไม่พบ COM Port | สายชาร์จอย่างเดียว / ไม่มี driver / Linux ไม่มีสิทธิ์ `dialout` |
| "บอร์ดไม่ตอบกลับ (No PONG)" | ยังไม่ได้อัปโหลด firmware, Baud ไม่ตรง, Serial Monitor เปิดค้าง, พอร์ตผิด |
| `IMU: FAIL` | ตรวจ SDA=21 SCL=22, 3V3, GND, ลองสลับสาย |
| แผงควบคุมถูกล็อก | อ่านข้อความสีเหลือง: ต้อง Connect → Calibrate Servo → ARM |
| Servo ครางที่ปลายทาง | ลด Limit / ปรับ min-max µs |
| Servo รีเซ็ตบอร์ดเอง / สัญญาณสั่น | แหล่งจ่ายไม่พอ หรือไม่ได้ต่อ GND ร่วม; เพิ่มตัวเก็บประจุ |
| Yaw ไม่นิ่ง / ผิดทิศ | ทำ Cal Mag ห่างโลหะ, ดู `MAG: DISTURBED`, ตรวจว่าแกน X/Y/Z ของชิปตรงกับแกนกลไก |
| โมเดล 3D หมุนกลับทิศ | เปลี่ยน Direction ของแกนนั้น (กลไก) — หรือกลับแนวชิป IMU |
| Upload ไม่ผ่าน | กดปุ่ม BOOT ค้างตอนขึ้น "Connecting…" |

## 8. สถานะฟังก์ชัน (ไม่มีปุ่มหลอก)
| ฟังก์ชัน | สถานะ |
|---|---|
| Simulation / Hardware / Mission / CSV / Graphs / Calibration | ✅ ใช้งานได้ (ทดสอบอัตโนมัติกับ fake device และ host build ของ filter) |
| ทดสอบกับฮาร์ดแวร์จริง (Servo + MPU9250) | ⚠ ยังไม่ได้ทดสอบกับกลไกของผู้ใช้ — ต้องทำ Calibration และทดสอบเองตามคู่มือ |
| NRF24L01 / ESP32 #2 | ⏳ ยังไม่รองรับ (แสดงสถานะ "reserved" ในโปรแกรม) |

## 9. หน้า Orbit Simulation (เว็บ: `/orbit.html`)

จำลองดาวเทียมโคจรรอบโลกพร้อมสถานีภาคพื้นดิน (ปุ่ม **🌍 Orbit** บนหน้าหลัก)

| ส่วน | รายละเอียด |
|---|---|
| โลก | พื้นผิว NASA Blue/Black Marble (กลางวัน/กลางคืนตามดวงอาทิตย์จริงของเวลา UTC ปัจจุบัน), บรรยากาศ, หมุนตามเวลาจริง (GMST) |
| วงโคจร | วงกลมแบบ Kepler (2-body) ปรับ Altitude / Inclination / RAAN ได้ · แสดงคาบ ความเร็ว Ground track พื้นที่ครอบคลุม |
| Ground Station | เลือกเมือง (Bangkok, Chiang Mai, Tokyo, Svalbard, Kennedy, Sydney) · จานรับสัญญาณหันตามดาวเทียม · Az/El/Range/Range-rate · ช่วง pass ถัดไป (AOS/LOS/Max el) |
| ลิงก์วิทยุ | UHF 437 MHz: FSPL, กำลังรับ, SNR, margin, **Doppler** คำนวณจากสูตรจริง · คลื่นทรงกลมและ packet ที่วิ่งระหว่างดาวเทียม↔สถานี (เห็นเมื่อ **AOS** เท่านั้น ใต้ขอบฟ้า = ไม่มีลิงก์) |
| Uplink | เลือกคำสั่ง (NADIR / SUN / SPIN / RIG) แล้วกด 📡 Uplink — ต้องมีลิงก์; ดาวเทียมรับแล้วทำตาม และส่ง ACK ทาง downlink |
| กล้อง | Earth · Follow Sat · Ground Station (มองจากพื้น) |
| RIG | โหมด RIG ให้ดาวเทียมหมุนตามท่าทางจากหน้า Ground Rig (เปิดอีกแท็บ): แสดงป้าย **SIMULATION** หรือ **HARDWARE (IMU จริง)** ชัดเจน ไม่ปะปนกัน |

ข้อควรรู้: ขนาดดาวเทียม/สถานีขยายเพื่อให้มองเห็น · ตัวเลขเป็นผลจำลองตามสูตร (ไม่ใช่ข้อมูลดาวเทียมจริง) · พื้นผิวโลกมาจากโครงการ three-globe (MIT) / NASA

## 10. เวอร์ชันและจำนวนรอบการพัฒนา

ทุกหน้า (เว็บ + Desktop) แสดง `v<major.minor>.<build> · รอบที่ <build>` โดย **build = จำนวน commit ทั้งหมด** (= จำนวนรอบที่พัฒนา)
อัปเดตอัตโนมัติ: Vercel รัน `tools/gen_version.mjs` ทุกครั้งที่ deploy (นับจาก git / GitHub API) และ `.githooks/pre-commit` อัปเดตไฟล์ `web/version.json` ทุกครั้งที่ commit (เปิดใช้ครั้งเดียว: `tools/setup_hooks.sh`)
เปลี่ยน major.minor ได้ที่ไฟล์ `VERSION`

## 11. ดวงอาทิตย์จำลอง + หมุนด้านบนไปหา ☀ (หน้า Ground Rig)

การ์ด **Sun** บนหน้า Ground Rig: มีดวงอาทิตย์จำลอง (☀ + เส้นแสง + แสงบนโมเดลตามทิศ) และ preset 3 จุด
| Preset | Azimuth / Elevation | มุมที่ต้องหมุน (Roll / Pitch / Yaw) |
|---|---|---|
| A · สูง | 0° / 60° | 0° / 30° / 0° |
| B · เฉียง | 45° / 40° | 0° / 50° / 45° |
| C · ต่ำ | −60° / 25° | 0° / 65° / −60° |

* "ด้านบนสุด" = หน้าบนของ CubeSat (แผ่นสีเหลืองที่มี MPU9250) · สูตร: Pitch = 90° − Elevation, Yaw = Azimuth, Roll = 0
* ปรับ Azimuth/Elevation เองได้ด้วยแถบเลื่อน แล้วกด **☀ หมุนด้านบนไปหาดวงอาทิตย์**
* โหมด Simulation: เลือก preset แล้วหมุนให้ทันที · โหมด Hardware: เลือก preset แล้วต้องกดปุ่มหมุนเอง (ต้อง Calibrate + ARM ก่อน)
* ถ้าทิศอยู่นอกช่วงหมุนของกลไก จะใช้คำตอบสำรอง (Pitch ติดลบ) หรือแจ้งเตือน ⚠
* ช่อง "ด้านบนห่างจาก ☀" แสดงมุมจริงจาก Actual (โหมด Hardware ใช้ค่า IMU) — เขียวเมื่อ < 2°
* ดวงอาทิตย์ในหน้านี้เป็น **ค่าจำลอง** (ไม่ใช่ตำแหน่งจริง)

## 12. หน้า Orbit: Ground Station และคำสั่งหมุนไปหาดวงอาทิตย์

* **Ground Station** โมเดลเต็ม: ลานคอนกรีต, อาคารควบคุม, เสา UHF + Yagi + ไฟบีคอน, จานพาราโบลาบนฐาน Az/El พร้อมก้านและ feed horn · จานหมุนตามดาวเทียมจริง (ความเร็ว 60°/s) · แสดง Dish Az/El · กล้อง **Station** เพื่อดูใกล้ ๆ
* **Sun Pointing**: คำนวณว่าต้องหมุนกี่องศาเพื่อให้ด้านบน (TOP) ของดาวเทียมชี้ดวงอาทิตย์ — ได้มุมรวม และเทียบเป็น Roll/Pitch/Yaw ในกรอบตัวดาวเทียม + เวลาที่ใช้ (อัตราหมุน 2°/วินาทีเวลาจำลอง)
* **Uplink Command**: `SUN` (ชี้ ☀ อัตโนมัติและติดตามต่อ) · `SLEW` (หมุนตามองศาที่กรอกเอง; ปุ่ม "คำนวณ → ใส่ค่าในช่อง SLEW" กรอกค่าให้) · `NADIR` · `SPIN` · `RIG` — ต้องมีลิงก์วิทยุ (AOS) จึงส่งได้ ดาวเทียมรับแล้วส่ง ACK กลับ

## 13. หน้า Wiring: แบบการต่อสาย 3 มิติ (`/wiring`)

ฉาก 3 มิติของอุปกรณ์จริงทุกชิ้น (ESP32 DevKit V1, MPU9250, Servo MG996R ×3, แหล่งจ่าย 5–6 V + รางไฟ + ตัวเก็บประจุ, PC, ESP32 #2 + NRF24L01) ขนาดประมาณจริง (1 หน่วย = 1 ซม.) พร้อมสายแต่ละเส้นต่อตามขาจริง แยกสี:

| สี | สาย |
|---|---|
| ส้ม | 3V3 → MPU9250 VCC (และ NRF24 VCC) |
| ดำ | GND ทุกจุด (รวม **GND ร่วม** ระหว่าง ESP32 กับรางไฟ Servo) |
| น้ำเงิน / เหลือง | I²C: GPIO21 SDA / GPIO22 SCL |
| เขียว / ขาว / ม่วง | สัญญาณ Servo: GPIO25 Roll / GPIO26 Pitch / GPIO27 Yaw |
| แดง (หนา) | ไฟ Servo 5–6 V: แหล่งจ่าย + → รางไฟ → V+ ของ Servo ทั้ง 3 ตัว (+ ตัวเก็บประจุ) |
| เทาเข้ม | สาย USB (ไฟ + Serial) |
| ฟ้า / ชมพู / เทาอ่อน / น้ำตาล / เขียวมะนาว | NRF24 (ตัวเลือก): CE=GPIO4 · CSN=GPIO5 · SCK=GPIO18 · MOSI=GPIO23 · MISO=GPIO19 |

* **ทางขวา = รายชื่ออุปกรณ์**: กดแล้วกล้องบินไปที่อุปกรณ์นั้น ไฮไลต์เฉพาะสายของมัน และแสดงตารางขา (กดแถวเพื่อดูสายเส้นนั้น) พร้อมข้อควรระวัง · คลิกอุปกรณ์/สายในฉาก 3D ก็ได้
* **ซ้าย**: ตารางสีสายทั้งหมด (กดดูทีละเส้น), ลำดับการต่อ 7 ขั้น (กดเพื่อดูสายของขั้นนั้น), ตัวเลือกแสดงชื่ออุปกรณ์/ชื่อขา/สัญญาณวิ่ง
* โหมดจำลอง: จุดสีวิ่งในสาย, LED บนบอร์ดกระพริบ และเขาของ Servo หมุนตามมุมจากหน้า Ground Rig (เปิดอีกแท็บ)
* โมเดลเป็นแบบประมาณ ตรวจตำแหน่งขาของบอร์ดคุณก่อนต่อ/จ่ายไฟเสมอ

## 14. หน้า NAPA-2 (`/napa2`) — ดาวเทียมจริงขนาดจริง

**แหล่งข้อมูลหลัก: [nanosats.eu/sat/napa-2](https://www.nanosats.eu/sat/napa-2)** (ดึงเมื่อ 30 พ.ย. 2026, หน้าอัปเดตล่าสุด 30 ก.ค. 2026) — หน้านั้นให้: ชื่อ (RTAF-Sat / RTAFSAT-2 / Firmament-2), 6U, NORAD 48963, ปล่อย 2021-06-30 (Falcon 9 Transporter-2 บน D-Orbit ION), ปล่อยออกจาก ION 2021-07-18 (deployer QuadPack XL ของ ISISpace), ผู้ใช้ Royal Thai Air Force, ผู้สร้าง AIVT โดย ISISpace / Operator ISISpace, Partners (ISISpace, Kubos, SCS Space, CubeSpace), ภารกิจ EO สำหรับ PPDR, **รายการ COTS: Platform ISISpace · Imager SCS Gecko · Imager Simera Triscape-100 · Thruster ThrustMe I2T5 (solid-iodine cold-gas)**, สถานะ **Reentry 2026-07-05**, รูปภาพที่ดาวเทียมถ่ายได้ 5 ภาพ (แสดงในการ์ด Images โดยลิงก์ตรงไปต้นทาง)
หน้า nanosats.eu **ไม่มีโมเดล 3 มิติหรือผังภายใน** — โมเดลนี้สร้างจากรายการระบบข้างต้น + ขนาด 6U มาตรฐาน (100 × 226.3 × 366 mm, 1 หน่วยฉาก = 1 cm) ตำแหน่ง/ขนาดชิ้นส่วนจึงเป็นภาพประกอบเสมอ

* ภายนอก: เซลล์แสงอาทิตย์, ช่องกล้อง Multiscape และ SCS Gecko (หน้า nadir), หัวฉีด I2T5 (ปลายด้าน +y), star tracker, sun sensor, บูม MTM กางได้, เสา UHF/VHF และ S-band, GNSS, LED beacon
* ภายใน: กล้องทั้งสอง, บอร์ด AOCS/GNSS/OBC/EPS/TRXVU/TXS, แบตเตอรี่, ถังไอโอดีน, actuator ตัวอย่าง
* ปุ่ม "เปิดโครงสร้าง" / "X-ray" / กางบูม / LED กระพริบ · ไม้บรรทัด 30 cm + กระดาษ A4 เทียบขนาด · เส้นบอกมิติ

**ระดับความมั่นใจ** (ป้ายในรายการ): ✔ มีแหล่งยืนยันว่ามีระบบนั้น · ~ ประมาณ (ทราบเพียงว่ามี/รุ่นไม่ระบุ: เซลล์แสงอาทิตย์, OBC, EPS, แบตเตอรี่) · ? ภาพประกอบ (ชนิด actuator ไม่ระบุ)
ข้อมูลที่ nanosats.eu ไม่มีและมาจากแหล่งเพิ่มเติม (ติดป้ายเป็นเลขอ้างอิงในหน้า): ชุด AOCS (star tracker / sun sensor / MTM), ตัวเลขความแม่นยำ, TRXVU/TXS, ความถี่ 401.124 MHz, วงโคจร 550 km / LTAN 14:30
**ความไม่สอดคล้องในแหล่ง:** nanosats.eu ระบุกล้องเป็น "Triscape-100" ในรายการ COTS แต่บรรยายว่า "Multiscape 7 แบนด์" (ISISPACE เรียก MultiScape100 CIS) · วงโคจร 550 km / LTAN 14:30 (บทความ) เทียบ 519×540 km (ฐานข้อมูลวงโคจร) · "19 km²" (ข่าว) เทียบ swath 19 km (สไลด์ผู้ผลิตตระกูล 100)

ปุ่ม "ดูวงโคจรแบบ NAPA-2" เปิดหน้า Orbit ด้วยวงโคจรใกล้เคียง (550 km, 97.5°, LTAN 14:30) เป็นการจำลอง ไม่ใช่ตำแหน่งจริง (ดาวเทียมกลับเข้าชั้นบรรยากาศแล้วตามข้อมูลข้างต้น)
