"""Clearance / range / load checks for the 3-axis 1U rig (all lengths in mm). Run: python3 design_check.py"""
import math
cube = 100.0
inner_w = 148.0                       # carrier inner width (y)
gap_back, gap_front = 22.0, 12.0      # carrier inner length = cube + gaps
inner_l = cube + gap_back + gap_front
axis_h = 130.0                        # pitch axis above the floor bottom
floor_t = 6.0
servo_len, servo_w, servo_body_out = 40.7, 19.7, 31.0   # MG996R, body length below the ears (approx.)
shaft_off = 10.35                     # shaft is ~10 mm from one end of the body
print(f'carrier inner: {inner_w:.0f} wide x {inner_l:.0f} long')

# 1) roll clearance: cube corner radius vs half of the inner width
r = cube * math.sqrt(2) / 2
print(f'1) roll: cube corner radius {r:.1f} mm vs half inner width {inner_w/2:.1f} mm -> clearance {inner_w/2 - r:.1f} mm  =>  full roll OK')
for w in (104, 130, 140, 146, 148):
    amax = None
    for a in range(0, 91):
        t = math.radians(a)
        if cube / 2 * (math.cos(t) + math.sin(t)) > w / 2:
            amax = a - 1; break
    print(f'   inner width {w}: free roll up to +-{amax if amax is not None else 90} deg')

# 2) pitch lower limit: lowest point of the roll-servo block swinging into the floor
back_outer = cube / 2 + gap_back + 3          # outer face of the back wall (x, negative side)
xs = -(back_outer + servo_body_out)           # end of the servo body
zs = -shaft_off                               # lowest z of the body (body centre is shaft_off from the shaft)
floor_top = -(axis_h - floor_t)
lim = None
for a in range(0, 90):
    t = math.radians(-a)
    z = -xs * math.sin(t) + zs * math.cos(t)
    if z <= floor_top:
        lim = a; break
reach = max(abs(xs) * math.sin(math.radians(90)) + abs(zs) * math.cos(math.radians(90)), 0)
print(f'2) pitch: back servo block reaches x={xs:.0f}; at +-90 deg its lowest point is {reach:.0f} mm below the axis; floor top is {-floor_top:.0f} mm below -> clearance {-floor_top - reach:.0f} mm' + ('' if lim is None else f' (first touch at {lim} deg)'))
r_front = math.hypot(back_outer, 45)
print(f'   front/back wall corners swing radius {r_front:.0f} mm < floor distance {axis_h - floor_t:.0f} mm -> OK')

# 3) yaw sweep: radius of the frame around the yaw axis
arm_far = 98 + 6     # servo-side arm outer face from the yaw axis (98 = inner distance)
print(f'3) yaw: frame sweeps radius {math.hypot(arm_far + 0, 15):.0f} mm (+ servo body outside the arm ~{servo_body_out:.0f} mm -> {arm_far + servo_body_out:.0f}); keep other parts outside ~{arm_far + servo_body_out + 15:.0f} mm or below the floor')

# 4) load estimates
m_cube, m_carrier, m_servo = 0.40, 0.06, 0.055
moving = m_cube + m_carrier + m_servo
moment = (m_servo * 100 + m_carrier * 5) * 10   # g*mm style: roll servo ~100 mm behind the pitch axis (kg*mm)
tau_imb = (m_servo * 0.100 * 9.81)              # N*m (imbalance of the roll servo at 100 mm)
print(f'4) pitch load: moving mass ~{moving*1000:.0f} g; imbalance torque ~{tau_imb*10.2:.2f} kg*cm  vs MG996R ~11 kg*cm (6 V) -> margin x{11/(tau_imb*10.2):.0f}; counterweight at the front wall recommended')
mass_yaw = moving + 0.05 + 0.04 + 0.12
print(f'   yaw axial load ~{mass_yaw:.2f} kg on the servo spline -> use a thrust bearing / support if > 0.5 kg or a real 1U (up to 1.33 kg)')
# 5) floor strip bending (PLA): two arms, each carrying half of the load at ~100 mm from the yaw axis
F = moving * 9.81 / 2; L = 0.1; b, h = 0.03, 0.006
sigma = F * L / (b * h * h / 6) / 1e6
I = b * h ** 3 / 12; defl = F * L ** 3 / (3 * 3e9 * I) * 1000
print(f'5) floor strip (PLA 6 mm): bending stress ~{sigma:.1f} MPa (PLA ~50), tip deflection ~{defl:.1f} mm -> OK')
print('6) cable hole O16 in a 30 mm strip leaves 7 mm each side; bundle ~O8-10 mm; yaw +-80 deg moves the hole ~' + f'{32.5*math.radians(80):.0f} mm -> keep >= 50 mm slack')
