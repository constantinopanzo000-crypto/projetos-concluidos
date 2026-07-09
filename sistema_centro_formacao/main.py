"""
main.py
Ponto de entrada do Sistema de Gestão de Centro de Formação.

Cria a janela principal com um QWebEngineView a carregar a interface HTML/CSS/JS
(ui/index.html) e liga o objeto `Bridge` (bridge.py) ao JavaScript através de
QWebChannel. Toda a lógica de negócio corre em Python; o JS apenas desenha a UI
e chama os métodos do backend.
"""

import sys
from pathlib import Path

from PySide6.QtCore import QUrl
from PySide6.QtGui import QIcon
from PySide6.QtWidgets import QApplication, QMainWindow
from PySide6.QtWebEngineWidgets import QWebEngineView
from PySide6.QtWebChannel import QWebChannel

from bridge import Bridge

BASE_DIR = Path(__file__).resolve().parent


class MainWindow(QMainWindow):
    def __init__(self):
        super().__init__()
        self.setWindowTitle("Sistema de Gestão — Centro de Formação")
        self.resize(1440, 900)
        self.setMinimumSize(1100, 700)

        icon_path = BASE_DIR / "assets" / "icons" / "app_icon.png"
        if icon_path.exists():
            self.setWindowIcon(QIcon(str(icon_path)))

        self.view = QWebEngineView(self)
        self.setCentralWidget(self.view)

        # --- Ponte Python <-> JavaScript ---
        self.bridge = Bridge()
        self.channel = QWebChannel(self.view.page())
        self.channel.registerObject("backend", self.bridge)
        self.view.page().setWebChannel(self.channel)

        index_path = BASE_DIR / "ui" / "index.html"
        self.view.load(QUrl.fromLocalFile(str(index_path)))


def main():
    QApplication.setOrganizationName("CentroFormacao")
    QApplication.setApplicationName("SistemaGestaoCentroFormacao")

    app = QApplication(sys.argv)
    window = MainWindow()
    window.show()
    sys.exit(app.exec())


if __name__ == "__main__":
    main()
