import os
import sys
import json

os.environ["QT_OPENGL"] = "software"

from PyQt5.QtCore import QUrl, QObject, pyqtSlot
from PyQt5.QtWidgets import QApplication, QMainWindow
from PyQt5.QtWebEngineWidgets import (
    QWebEngineView,
    QWebEngineSettings,
    QWebEngineProfile,
    QWebEnginePage
)
from PyQt5.QtWebChannel import QWebChannel

from banco import GerenciadorBanco


class PonteDeComunicacao(QObject):
    def __init__(self):
        super().__init__()
        self.db = GerenciadorBanco()

    # =========================
    # GET TRANSACOES
    # =========================
    @pyqtSlot(result=str)
    def obter_transacoes(self):
        try:
            return json.dumps(self.db.listar_todas())
        except Exception as e:
            return json.dumps({
                "sucesso": False,
                "erro": str(e)
            })

    # =========================
    # INSERT TRANSACAO
    # =========================
    @pyqtSlot(str, str, str, result=str)
    def cadastrar_transacao(self, descricao, valor, tipo):
        try:
            valor_float = float(str(valor).replace(',', '.'))

            return json.dumps(
                self.db.inserir(descricao, valor_float, tipo)
            )

        except Exception as e:
            return json.dumps({
                "sucesso": False,
                "erro": str(e)
            })

    # =========================
    # DELETE TRANSACAO
    # =========================
    @pyqtSlot(int, result=str)
    def deletar_transacao(self, id_transacao):
        try:
            return json.dumps(self.db.remover(id_transacao))
        except Exception as e:
            return json.dumps({
                "sucesso": False,
                "erro": str(e)
            })


class JanelaPrincipal(QMainWindow):
    def __init__(self):
        super().__init__()

        self.setWindowTitle("Finanças Elite | SMART-CODE")
        self.resize(1000, 650)

        # Perfil Qt WebEngine
        perfil = QWebEngineProfile.defaultProfile()
        perfil.settings().setAttribute(
            QWebEngineSettings.LocalContentCanAccessRemoteUrls, True
        )
        perfil.settings().setAttribute(
            QWebEngineSettings.LocalContentCanAccessFileUrls, True
        )

        # Página + WebView
        self.pagina = QWebEnginePage(perfil, self)
        self.navegador = QWebEngineView()
        self.navegador.setPage(self.pagina)
        self.setCentralWidget(self.navegador)

        # WebChannel (PONTE)
        self.canal = QWebChannel()
        self.ponte = PonteDeComunicacao()

        self.canal.registerObject("backend", self.ponte)
        self.pagina.setWebChannel(self.canal)

        # Carregar HTML
        caminho_atual = os.path.dirname(os.path.abspath(__file__))
        caminho_html = os.path.join(caminho_atual, "index.html")

        self.navegador.setUrl(QUrl.fromLocalFile(caminho_html))


if __name__ == "__main__":
    app = QApplication(sys.argv)
    janela = JanelaPrincipal()
    janela.show()
    sys.exit(app.exec_())