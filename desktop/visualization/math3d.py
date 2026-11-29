"""Rotation helpers. Convention: right-handed, Z up. R = Rz(yaw) @ Ry(pitch) @ Rx(roll)."""
import numpy as np


def euler_to_matrix(roll_deg: float, pitch_deg: float, yaw_deg: float) -> np.ndarray:
    r, p, y = np.radians([roll_deg, pitch_deg, yaw_deg])
    cr, sr, cp, sp, cy, sy = np.cos(r), np.sin(r), np.cos(p), np.sin(p), np.cos(y), np.sin(y)
    return np.array([
        [cy * cp, cy * sp * sr - sy * cr, cy * sp * cr + sy * sr],
        [sy * cp, sy * sp * sr + cy * cr, sy * sp * cr - cy * sr],
        [-sp, cp * sr, cp * cr],
    ])


def rot_z(deg: float) -> np.ndarray:
    return euler_to_matrix(0, 0, deg)


def rot_y(deg: float) -> np.ndarray:
    return euler_to_matrix(0, deg, 0)


def matrix4(R: np.ndarray) -> list:
    """Row-major 4x4 list for QMatrix4x4."""
    m = np.eye(4)
    m[:3, :3] = R
    return m.flatten().tolist()
