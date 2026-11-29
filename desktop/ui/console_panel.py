"""Serial console: TX / RX / info / errors."""
from PySide6.QtWidgets import QCheckBox, QHBoxLayout, QPlainTextEdit, QPushButton, QVBoxLayout, QWidget

from communication.serial_link import SerialLink

COLORS = {"TX": "#19d3ff", "RX": "#2ee6a0", "INFO": "#9fb8d0", "ERR": "#ff6a5a"}


class ConsolePanel(QWidget):
    def __init__(self, link: SerialLink):
        super().__init__()
        lay = QVBoxLayout(self)
        lay.setContentsMargins(4, 4, 4, 4)
        bar = QHBoxLayout()
        self.chk = QCheckBox("Auto-scroll")
        self.chk.setChecked(True)
        btn = QPushButton("Clear")
        bar.addWidget(self.chk)
        bar.addStretch()
        bar.addWidget(btn)
        lay.addLayout(bar)
        self.text = QPlainTextEdit()
        self.text.setReadOnly(True)
        self.text.setMaximumBlockCount(800)
        lay.addWidget(self.text)
        btn.clicked.connect(self.text.clear)
        link.log.connect(self.add)

    def add(self, kind: str, msg: str):
        c = COLORS.get(kind, "#d6e6f5")
        msg = msg.replace("&", "&amp;").replace("<", "&lt;")
        self.text.appendHtml(f"<span style='color:{c}'><b>{kind:<4}</b> {msg}</span>")
        if self.chk.isChecked():
            self.text.verticalScrollBar().setValue(self.text.verticalScrollBar().maximum())
