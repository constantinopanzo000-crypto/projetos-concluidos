import sys, os
from winotify import Notification
from PySide6.QtCore import Qt
from PySide6.QtCore import QUrl
from PySide6.QtGui import QIcon
from PySide6.QtWebEngineWidgets import QWebEngineView
from PySide6.QtWidgets import QMainWindow, QApplication

def global_path(relative_path):
    if hasattr(sys, "_MEIPASS"):
        return os.path.join(sys._MEIPASS, relative_path)
    return os.path.join(os.path.abspath("."), relative_path)

def show_notification(title, text, icon):
    notification = Notification(
        app_id= 'Distribuição Eletrônica',
        title= title,
        msg= text,
        icon= icon
    )
    notification.show()

class Window(QMainWindow):
    def __init__(self):
        super().__init__()


        ui_path = os.path.abspath(global_path('tela.html'))
        self.setWindowTitle("Distribuição Eletrônica")
        self.setWindowIcon(QIcon('app.ico'))

        self.resize(700, 900)

        self.load_ui = QWebEngineView()
        self.load_ui.setUrl(QUrl.fromLocalFile(ui_path))
        self.setCentralWidget(self.load_ui)

        title = 'Inicalido com sucesso.'
        text = 'O programa está pronto a executar'
        icon = global_path('app.ico')

        show_notification(title, text, icon)

app = QApplication(sys.argv)
window = Window()
window.show()
sys.exit(app.exec())