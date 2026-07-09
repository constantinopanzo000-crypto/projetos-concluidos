import os

import sys



from PyQt5.QtCore import QUrl

from PyQt5.QtGui import QIcon

from PyQt5.QtWebEngineWidgets import QWebEngineView

from PyQt5.QtWidgets import QMainWindow, QApplication



def caminho_interno(caminho_relativo):

    if hasattr(sys, '_MEIPASS'):

        return os.path.join(sys._MEIPASS, caminho_relativo)

    return os.path.join(os.path.abspath('.'), caminho_relativo)



class Jogo(QMainWindow):

    def __init__(self):

        super().__init__()

        

        self.setWindowTitle('Space Defender')

        self.resize(800, 500)



        caminho = caminho_interno('game.html')

        caminho_icone = caminho_interno('icon/icone_game.png')

        self.setWindowIcon(QIcon(caminho_icone))

        

        self.janela = QWebEngineView()

        self.janela.setUrl(QUrl.fromLocalFile(caminho))

        self.setCentralWidget(self.janela)

        

game = QApplication(sys.argv)

janela = Jogo()

janela.show()

sys.exit(game.exec_()) 

