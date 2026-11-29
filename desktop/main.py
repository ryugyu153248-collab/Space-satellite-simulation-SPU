"""Satellite Attitude Simulator & Hardware Control System - Desktop application.

Run:  python main.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


def main() -> int:
    from PySide6.QtWidgets import QApplication
    import pyqtgraph as pg
    from ui import theme
    from ui.main_window import MainWindow

    pg.setConfigOptions(antialias=True)
    app = QApplication(sys.argv)
    app.setApplicationName("Satellite Attitude Simulator")
    app.setStyleSheet(theme.QSS)
    win = MainWindow()
    win.show()
    return app.exec()


if __name__ == "__main__":
    sys.exit(main())
