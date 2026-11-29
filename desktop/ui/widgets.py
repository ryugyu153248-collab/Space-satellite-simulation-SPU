from PySide6.QtCore import Qt
from PySide6.QtWidgets import QFrame, QLabel, QVBoxLayout, QWidget

from . import theme


class Card(QFrame):
    """Titled panel."""

    def __init__(self, title: str, parent=None):
        super().__init__(parent)
        self.setObjectName("card")
        outer = QVBoxLayout(self)
        outer.setContentsMargins(10, 8, 10, 10)
        outer.setSpacing(6)
        self.title = QLabel(title.upper())
        self.title.setObjectName("cardTitle")
        outer.addWidget(self.title)
        self.body = QVBoxLayout()
        self.body.setSpacing(6)
        outer.addLayout(self.body)


class Led(QLabel):
    COLORS = {"off": "#33465c", "ok": theme.GREEN, "warn": theme.AMBER, "bad": theme.RED, "busy": theme.CYAN}

    def __init__(self, parent=None):
        super().__init__(parent)
        self.setFixedSize(12, 12)
        self.set("off")

    def set(self, kind: str):
        c = self.COLORS.get(kind, self.COLORS["off"])
        self.setStyleSheet(f"background:{c};border-radius:6px;border:1px solid rgba(0,0,0,0.5);")


def dim_label(text: str = "") -> QLabel:
    l = QLabel(text)
    l.setObjectName("dim")
    return l


def mono_label(text: str = "") -> QLabel:
    l = QLabel(text)
    l.setObjectName("mono")
    return l
