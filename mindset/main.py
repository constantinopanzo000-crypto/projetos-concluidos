import sys
import os
from PySide6.QtWidgets import QApplication, QSystemTrayIcon, QStyle, QFileDialog, QMessageBox
from PySide6.QtWebEngineWidgets import QWebEngineView
from PySide6.QtWebEngineCore import QWebEnginePage, QWebEngineProfile
from PySide6.QtCore import QUrl, Qt

# 1. CLASSE DA PÁGINA (Interceta comandos do JavaScript)
class CustomWebPage(QWebEnginePage):
    def __init__(self, profile, browser_window):
        super().__init__(profile, browser_window)
        self.browser_window = browser_window

    def acceptNavigationRequest(self, url, navigation_type, is_main_frame):
        # Esquema para o Modo Mini
        if url.scheme() == "mindset" and url.host() == "toggle-mini":
            self.browser_window.toggle_mini_mode()
            return False
        
        # Esquema para a exportação do PDF
        if url.scheme() == "mindset" and url.host() == "print-pdf":
            self.browser_window.exportar_para_pdf()
            return False
            
        return super().acceptNavigationRequest(url, navigation_type, is_main_frame)

# 2. CLASSE DA JANELA PRINCIPAL
class MindsetBrowser(QWebEngineView):
    def __init__(self):
        super().__init__()
        self.setWindowTitle("Mindset - A sua Agenda de Estudo")
        self.resize(1200, 800)
        
        self.is_mini = False
        self.old_geometry = None
        self.original_flags = self.windowFlags()

    def toggle_mini_mode(self):
        if not self.is_mini:
            self.old_geometry = self.geometry()
            self.setWindowFlags(self.original_flags | Qt.WindowStaysOnTopHint)
            self.resize(360, 260)
            self.show()
            self.is_mini = True
        else:
            self.setWindowFlags(self.original_flags)
            if self.old_geometry:
                self.setGeometry(self.old_geometry)
            else:
                self.resize(1200, 800)
            self.show()
            self.is_mini = False
        
        self.page().runJavaScript("document.body.classList.toggle('mini-player-mode');")

    def exportar_para_pdf(self):
        caminho_sugerido = os.path.expanduser("~/Desktop/Resumo_Mindset.pdf")
        
        caminho_arquivo, _ = QFileDialog.getSaveFileName(
            self,
            "Exportar Relatório de Estudo para PDF",
            caminho_sugerido,
            "Documentos PDF (*.pdf)"
        )
        
        if caminho_arquivo:
            self.page().printToPdf(caminho_arquivo)
            nome_base = os.path.basename(caminho_arquivo)
            self.page().runJavaScript(f"alert('Sucesso! O teu resumo foi guardado como: {nome_base}');")

    # Interceta o clique no 'X' para fechar a janela
    def closeEvent(self, event):
        # Se a flag de fecho imediato estiver ativa, encerra o programa diretamente
        if hasattr(self, '_fechar_agora') and self._fechar_agora:
            event.accept()
            return

        # Ignora temporariamente o fecho para podermos verificar o estado no JS primeiro
        event.ignore()
        
        # Pede ao JavaScript para ler a chave da sessão e envia o resultado para a função de decisão
        self.page().runJavaScript(
            "localStorage.getItem('mindset_logged_in');", 
            self.processar_fecho_baseado_na_sessao
        )

    def processar_fecho_baseado_na_sessao(self, resultado_sessao):
        """Avalia se existe um utilizador logado para decidir se mostra a pergunta"""
        # Se o localStorage retornar vazio, null ou string "null", significa que está deslogado
        if not resultado_sessao or resultado_sessao == "null":
            self._fechar_agora = True
            self.close()
            return

        # Caso contrário, há uma sessão ativa! Mostramos a caixa de diálogo
        caixa_mensagem = QMessageBox(self)
        caixa_mensagem.setWindowTitle("Sair do Sistema")
        caixa_mensagem.setText("Antes de sair, escolhe o que queres fazer com a tua sessão atual:")
        caixa_mensagem.setIcon(QMessageBox.Icon.Question)
        
        btn_terminar = caixa_mensagem.addButton("Terminar Sessão", QMessageBox.ButtonRole.YesRole)
        btn_manter = caixa_mensagem.addButton("Manter Iniciada", QMessageBox.ButtonRole.NoRole)
        btn_cancelar = caixa_mensagem.addButton("Cancelar", QMessageBox.ButtonRole.RejectRole)
        
        caixa_mensagem.exec()
        
        if caixa_mensagem.clickedButton() == btn_terminar:
            self._fechar_agora = True
            # Apaga os dados no JS e fecha a janela assim que terminar a limpeza
            self.page().runJavaScript("localStorage.removeItem('mindset_logged_in');", lambda _: self.close())
            
        elif caixa_mensagem.clickedButton() == btn_manter:
            self._fechar_agora = True
            self.close()   # Fecha mantendo os dados intactos
            
        else:
            # Se clicou em "Cancelar", não faz nada e mantém a aplicação aberta
            pass

# 3. EXECUÇÃO DO APLICATIVO
app = QApplication(sys.argv)

bandeja = QSystemTrayIcon(app)
icone_padrao = app.style().standardIcon(QStyle.StandardPixmap.SP_ComputerIcon)
bandeja.setIcon(icone_padrao)
bandeja.show()

browser = MindsetBrowser()

pasta_dados = os.path.abspath("mindset_dados") 
perfil = QWebEngineProfile("MindsetProfile", browser)
perfil.setPersistentStoragePath(pasta_dados)

def apresentar_notificacao(notificacao):
    titulo_com_app = f"Mindset | {notificacao.title()}"
    bandeja.showMessage(titulo_com_app, notificacao.message(), QSystemTrayIcon.MessageIcon.Information, 5000)
    notificacao.show()

perfil.setNotificationPresenter(apresentar_notificacao)
pagina = CustomWebPage(perfil, browser)
browser.setPage(pagina)

def gerir_permissoes(url, feature):
    if feature == QWebEnginePage.Feature.Notifications:
        browser.page().setFeaturePermission(url, feature, QWebEnginePage.PermissionPolicy.PermissionGrantedByUser)

def caminho_global(caminho):
    if hasattr(sys, "_MEIPASS"):
        return os.path.join(sys._MEIPASS, caminho)
    return os.path.join(os.path.abspath('.'), caminho)

browser.page().featurePermissionRequested.connect(gerir_permissoes)

caminho = caminho_global('index.html')
browser.load(QUrl.fromLocalFile(caminho))
browser.show()

sys.exit(app.exec())