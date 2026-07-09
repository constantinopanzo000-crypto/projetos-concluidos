import sqlite3

class GerenciadorBanco:
    def __init__(self):
        self.db_name = "financas.db"
        self._criar_tabela()

    def _conectar(self):
        return sqlite3.connect(self.db_name)

    def _criar_tabela(self):
        with self._conectar() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS transacoes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    descricao TEXT NOT NULL,
                    valor REAL NOT NULL,
                    tipo TEXT NOT NULL
                )
            """)
            conn.commit()

    def listar_todas(self):
        try:
            with self._conectar() as conn:
                cursor = conn.cursor()
                cursor.execute("SELECT id, descricao, valor, tipo FROM transacoes ORDER BY id DESC")
                linhas = cursor.fetchall()
                
                lista = []
                saldo = 0.0
                for r in linhas:
                    lista.append({"id": r[0], "descricao": r[1], "valor": r[2], "tipo": r[3]})
                    if r[3] == "entrada":
                        saldo += r[2]
                    else:
                        saldo -= r[2]
                        
                return {"sucesso": True, "transacoes": lista, "saldo": saldo}
        except Exception as e:
            return {"sucesso": False, "transacoes": [], "saldo": 0, "erro": str(e)}

    def inserir(self, descricao, valor, tipo):
        try:
            with self._conectar() as conn:
                cursor = conn.cursor()
                cursor.execute(
                    "INSERT INTO transacoes (descricao, valor, tipo) VALUES (?, ?, ?)",
                    (descricao, float(valor), tipo)
                )
                conn.commit()
                return {"sucesso": True}
        except Exception as e:
            return {"sucesso": False, "erro": str(e)}

    def remover(self, id_transacao):
        try:
            with self._conectar() as conn:
                cursor = conn.cursor()
                cursor.execute("DELETE FROM transacoes WHERE id = ?", (int(id_transacao),))
                conn.commit()
                return {"sucesso": True}
        except Exception as e:
            return {"sucesso": False, "erro": str(e)}