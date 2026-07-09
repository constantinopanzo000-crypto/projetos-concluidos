from winotify import Notification
from PySide6.QtCore import QUrl
from PySide6.QtWidgets import QMainWindow, QApplication
from PySide6.QtWebEngineWidgets import QWebEngineView
from PySide6.QtWebEngineCore import QWebEngineProfile, QWebEngineSettings

import sys
import os

def caminho_absoluto(caminho_relativo):
    if hasattr(sys, "_MEIPASS"):
        return os.path.join(sys._MEIPASS, caminho_relativo)
    return os.path.join(os.path.abspath('.'), caminho_relativo)

class Janela(QMainWindow):
    def __init__(self):
        super().__init__()
        self.setWindowTitle("Gerador de Senhas")
        self.resize(492, 890)
        self.setMinimumSize(492, 890)

        notificacao = Notification(
            app_id= 'Gerenciador de Senha',
            title= 'Inicializado',
            msg= 'Começe a gerar as suas senhas seguras'
        )
        notificacao.show()

        profile = QWebEngineProfile.defaultProfile()
        settings = profile.settings()
        settings.setAttribute(QWebEngineSettings.WebAttribute.JavascriptCanAccessClipboard, True)
        settings.setAttribute(QWebEngineSettings.WebAttribute.LocalStorageEnabled, True)

        caminho_ui = caminho_absoluto('index.html')

        self.janela = QWebEngineView()
        self.janela.setUrl(QUrl.fromLocalFile(caminho_ui))
        self.setCentralWidget(self.janela)

app = QApplication(sys.argv)
janela = Janela()
janela.show()
sys.exit(app.exec())