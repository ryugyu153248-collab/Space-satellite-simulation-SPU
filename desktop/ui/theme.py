"""Dark 'ground control station' theme."""

BG = "#060c18"
PANEL = "#0c1a2d"
PANEL2 = "#112540"
BORDER = "#1d3a5c"
TEXT = "#d6e6f5"
DIM = "#7f9bb8"
CYAN = "#19d3ff"
BLUE = "#1e6fd9"
GREEN = "#2ee6a0"
AMBER = "#ffb020"
RED = "#ff3b4e"
SIM_COLOR = "#7fd6ff"
HW_COLOR = "#2ee6a0"

QSS = f"""
* {{ font-family: 'Segoe UI','Noto Sans Thai','Leelawadee UI','Tahoma','DejaVu Sans',sans-serif; font-size: 12px; color: {TEXT}; }}
QMainWindow, QWidget#root, QDialog {{ background: {BG}; }}
QWidget {{ background: transparent; }}
QScrollArea, QScrollArea > QWidget > QWidget {{ background: transparent; border: none; }}
QFrame#card {{ background: {PANEL}; border: 1px solid {BORDER}; border-radius: 8px; }}
QLabel#cardTitle {{ color: {CYAN}; font-weight: 700; letter-spacing: 1px; font-size: 11px; }}
QLabel#dim {{ color: {DIM}; }}
QLabel#mono {{ font-family: Consolas,'DejaVu Sans Mono',monospace; font-size: 13px; }}
QLabel#big {{ font-size: 15px; font-weight: 700; }}
QLabel#banner {{ background: #3a2a05; color: {AMBER}; border: 1px solid #6b4a0b; border-radius: 6px; padding: 6px 8px; }}
QLabel#bannerOk {{ background: #06301f; color: {GREEN}; border: 1px solid #0b6b44; border-radius: 6px; padding: 6px 8px; }}
QWidget#topbar {{ background: {PANEL}; border-bottom: 1px solid {BORDER}; }}
QLabel#appTitle {{ font-size: 15px; font-weight: 800; letter-spacing: 2px; color: {CYAN}; }}
QPushButton {{ background: {PANEL2}; border: 1px solid {BORDER}; border-radius: 6px; padding: 5px 10px; }}
QPushButton:hover {{ border-color: {CYAN}; background: #16315a; }}
QPushButton:pressed {{ background: #0b1d38; }}
QPushButton:disabled {{ color: #4d637c; border-color: #14263d; background: #0a1626; }}
QPushButton#primary {{ background: #0e4f86; border-color: {CYAN}; font-weight: 700; }}
QPushButton#primary:hover {{ background: #1368b3; }}
QPushButton#danger {{ background: #5a0f1a; border-color: {RED}; font-weight: 700; }}
QPushButton#danger:hover {{ background: #82172a; }}
QPushButton#estop {{ background: {RED}; color: white; border: 2px solid #ffb3bb; border-radius: 8px; font-size: 15px;
                    font-weight: 900; padding: 8px 22px; letter-spacing: 1px; }}
QPushButton#estop:hover {{ background: #ff6071; }}
QPushButton#estop {{ color: white; }}
QPushButton#mode {{ padding: 8px 16px; font-weight: 700; border-radius: 6px; }}
QPushButton#mode:checked {{ background: #0e4f86; border-color: {CYAN}; color: white; }}
QPushButton#step {{ min-width: 28px; max-width: 34px; font-weight: 800; font-size: 14px; padding: 2px; }}
QPushButton#smallBtn {{ padding: 3px 8px; background: rgba(10,25,45,200); }}
QPushButton:checked {{ background: #0e4f86; border-color: {CYAN}; }}
QComboBox, QSpinBox, QDoubleSpinBox, QLineEdit {{ background: #081322; border: 1px solid {BORDER}; border-radius: 5px; padding: 3px 6px;
                                                 selection-background-color: {BLUE}; }}
QComboBox:hover, QSpinBox:hover, QDoubleSpinBox:hover {{ border-color: {CYAN}; }}
QComboBox QAbstractItemView {{ background: #081322; selection-background-color: {BLUE}; border: 1px solid {BORDER}; }}
QSlider::groove:horizontal {{ height: 6px; background: #0a1a30; border: 1px solid {BORDER}; border-radius: 3px; }}
QSlider::sub-page:horizontal {{ background: {BLUE}; border-radius: 3px; }}
QSlider::handle:horizontal {{ background: {CYAN}; width: 16px; margin: -6px 0; border-radius: 8px; }}
QCheckBox {{ spacing: 6px; }}
QCheckBox::indicator {{ width: 15px; height: 15px; border: 1px solid {BORDER}; border-radius: 3px; background: #081322; }}
QCheckBox::indicator:checked {{ background: {CYAN}; }}
QTabWidget::pane {{ border: 1px solid {BORDER}; border-radius: 6px; background: {PANEL}; top: -1px; }}
QTabBar::tab {{ background: #0a1626; border: 1px solid {BORDER}; padding: 6px 14px; border-top-left-radius: 6px; border-top-right-radius: 6px; margin-right: 2px; }}
QTabBar::tab:selected {{ background: {PANEL2}; color: {CYAN}; }}
QPlainTextEdit {{ background: #050b15; border: 1px solid {BORDER}; font-family: Consolas,'DejaVu Sans Mono',monospace; font-size: 11px; }}
QStatusBar {{ background: {PANEL}; border-top: 1px solid {BORDER}; }}
QStatusBar QLabel {{ background: transparent; }}
QSplitter::handle {{ background: {BG}; }}
QScrollBar:vertical {{ background: {BG}; width: 10px; }}
QScrollBar::handle:vertical {{ background: {BORDER}; border-radius: 5px; min-height: 24px; }}
QScrollBar::add-line, QScrollBar::sub-line {{ height: 0; width: 0; }}
QToolTip {{ background: {PANEL2}; color: {TEXT}; border: 1px solid {CYAN}; }}
QGroupBox {{ border: 1px solid {BORDER}; border-radius: 6px; margin-top: 10px; padding-top: 8px; }}
QGroupBox::title {{ subcontrol-origin: margin; left: 8px; color: {CYAN}; }}
QMessageBox {{ background: {PANEL}; }}
"""
