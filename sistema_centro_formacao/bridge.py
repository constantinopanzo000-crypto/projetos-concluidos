"""
bridge.py
Objeto central exposto ao JavaScript via QWebChannel.
TODA a lógica de negócio do sistema vive aqui em Python — o JS apenas invoca
estes métodos e desenha o resultado no ecrã.

Convenção: todos os slots recebem/devolvem strings JSON (mais simples e robusto
para atravessar o QWebChannel do que dicts aninhados complexos).
"""

import json
import os
import subprocess
import sys
from datetime import datetime

from PySide6.QtCore import QObject, Signal, Slot

import database as db
import auth
import utils
import pdf_generator
import exports

DEFAULT_CONFIG = {
    "nome_centro": "Centro de Formação",
    "tema": "claro",
    "cor_primaria": "#1E3A5F",
    "cor_acento": "#C9A227",
    "fonte": "Sora",
    "moeda": "Kz",
    "raio_borda": "10",
    "densidade": "confortavel",
}


def _ok(data=None, **extra):
    payload = {"success": True}
    if data is not None:
        payload["data"] = data
    payload.update(extra)
    return json.dumps(payload, ensure_ascii=False)


def _fail(message):
    return json.dumps({"success": False, "message": message}, ensure_ascii=False)


class Bridge(QObject):
    toastRequested = Signal(str, str)  # (tipo, mensagem) - notificações espontâneas ao JS

    def __init__(self):
        super().__init__()
        db.ensure_db()
        auth.ensure_admin_seed()
        cfg = db.load("config")
        if not cfg:
            db.save("config", DEFAULT_CONFIG)
        self.current_user = None

    # ------------------------------------------------------------------
    # AUTENTICAÇÃO
    # ------------------------------------------------------------------
    @Slot(str, str, result=str)
    def login(self, username, password):
        resultado = auth.autenticar(username, password)
        if resultado["success"]:
            self.current_user = resultado["user"]
        return json.dumps(resultado, ensure_ascii=False)

    @Slot(result=str)
    def logout(self):
        if self.current_user:
            db.registar_auditoria(self.current_user["nome_completo"], "logout", "")
        self.current_user = None
        return _ok()

    @Slot(result=str)
    def utilizador_atual(self):
        return json.dumps({"user": self.current_user}, ensure_ascii=False)

    def _log(self, acao, detalhes=""):
        nome = self.current_user["nome_completo"] if self.current_user else "Sistema"
        db.registar_auditoria(nome, acao, detalhes)

    def _autorizado(self, seccao):
        if not self.current_user:
            return False
        return auth.tem_permissao(self.current_user["role"], seccao)

    # ------------------------------------------------------------------
    # UTILIZADORES (gestão de contas - apenas admin)
    # ------------------------------------------------------------------
    @Slot(result=str)
    def listar_utilizadores(self):
        if not self._autorizado("utilizadores"):
            return _fail("Sem permissão.")
        users = db.load("utilizadores")
        publicos = [{k: v for k, v in u.items() if k not in ("password_hash", "salt")} for u in users]
        return _ok(publicos)

    @Slot(str, result=str)
    def criar_utilizador(self, dados_json):
        if not self._autorizado("utilizadores"):
            return _fail("Sem permissão.")
        dados = json.loads(dados_json)
        for campo in ("username", "nome_completo", "password", "role"):
            erro = utils.validar_nao_vazio(dados.get(campo), campo)
            if erro:
                return _fail(erro)
        if dados["role"] not in auth.ROLES:
            return _fail("Perfil inválido.")
        users = db.load("utilizadores")
        if any(u["username"].lower() == dados["username"].strip().lower() for u in users):
            return _fail("Já existe um utilizador com esse nome de acesso.")
        pwd_hash, salt = auth._hash_password(dados["password"])
        novo = {
            "id": db.next_id("USR"),
            "username": dados["username"].strip(),
            "nome_completo": dados["nome_completo"].strip(),
            "password_hash": pwd_hash,
            "salt": salt,
            "role": dados["role"],
            "ativo": True,
            "professor_id": dados.get("professor_id"),
            "criado_em": datetime.now().isoformat(timespec="seconds"),
        }
        users.append(novo)
        db.save("utilizadores", users)
        self._log("criar_utilizador", novo["username"])
        return _ok({"id": novo["id"]})

    @Slot(str, result=str)
    def atualizar_utilizador(self, dados_json):
        if not self._autorizado("utilizadores"):
            return _fail("Sem permissão.")
        dados = json.loads(dados_json)
        users = db.load("utilizadores")
        for u in users:
            if u["id"] == dados.get("id"):
                u["nome_completo"] = dados.get("nome_completo", u["nome_completo"])
                u["role"] = dados.get("role", u["role"])
                u["ativo"] = dados.get("ativo", u["ativo"])
                u["professor_id"] = dados.get("professor_id", u.get("professor_id"))
                if dados.get("password"):
                    pwd_hash, salt = auth._hash_password(dados["password"])
                    u["password_hash"], u["salt"] = pwd_hash, salt
                db.save("utilizadores", users)
                self._log("atualizar_utilizador", u["username"])
                return _ok()
        return _fail("Utilizador não encontrado.")

    @Slot(str, result=str)
    def eliminar_utilizador(self, user_id):
        if not self._autorizado("utilizadores"):
            return _fail("Sem permissão.")
        users = db.load("utilizadores")
        if self.current_user and self.current_user["id"] == user_id:
            return _fail("Não pode eliminar a própria conta enquanto tem sessão iniciada.")
        novos = [u for u in users if u["id"] != user_id]
        if len(novos) == len(users):
            return _fail("Utilizador não encontrado.")
        db.save("utilizadores", novos)
        self._log("eliminar_utilizador", user_id)
        return _ok()

    # ------------------------------------------------------------------
    # CURSOS
    # ------------------------------------------------------------------
    @Slot(result=str)
    def listar_cursos(self):
        return _ok(db.load("cursos"))

    @Slot(str, result=str)
    def criar_curso(self, dados_json):
        if not self._autorizado("cursos"):
            return _fail("Sem permissão.")
        dados = json.loads(dados_json)
        erro = utils.validar_nao_vazio(dados.get("nome"), "Nome do curso")
        if erro:
            return _fail(erro)
        cursos = db.load("cursos")
        novo = {
            "id": db.next_id("CUR"),
            "nome": dados["nome"].strip(),
            "duracao_meses": dados.get("duracao_meses", 6),
            "mensalidade_padrao": dados.get("mensalidade_padrao", 0),
            "disciplinas": dados.get("disciplinas", []),
            "descricao": dados.get("descricao", ""),
        }
        cursos.append(novo)
        db.save("cursos", cursos)
        self._log("criar_curso", novo["nome"])
        return _ok({"id": novo["id"]})

    @Slot(str, result=str)
    def atualizar_curso(self, dados_json):
        if not self._autorizado("cursos"):
            return _fail("Sem permissão.")
        dados = json.loads(dados_json)
        cursos = db.load("cursos")
        for c in cursos:
            if c["id"] == dados.get("id"):
                c.update({k: v for k, v in dados.items() if k != "id"})
                db.save("cursos", cursos)
                self._log("atualizar_curso", c["nome"])
                return _ok()
        return _fail("Curso não encontrado.")

    @Slot(str, result=str)
    def eliminar_curso(self, curso_id):
        if not self._autorizado("cursos"):
            return _fail("Sem permissão.")
        alunos = db.load("alunos")
        if any(a["curso_id"] == curso_id and a.get("status") == "ativo" for a in alunos):
            return _fail("Não é possível eliminar: existem alunos ativos matriculados neste curso.")
        cursos = db.load("cursos")
        novos = [c for c in cursos if c["id"] != curso_id]
        db.save("cursos", novos)
        self._log("eliminar_curso", curso_id)
        return _ok()

    # ------------------------------------------------------------------
    # MATRÍCULA DE ALUNOS
    # ------------------------------------------------------------------
    @Slot(str, result=str)
    def listar_alunos(self, filtro_json="{}"):
        alunos = db.load("alunos")
        filtro = json.loads(filtro_json or "{}")
        status = filtro.get("status")
        curso_id = filtro.get("curso_id")
        if status:
            alunos = [a for a in alunos if a.get("status") == status]
        if curso_id:
            alunos = [a for a in alunos if a.get("curso_id") == curso_id]
        alunos = sorted(alunos, key=lambda a: a.get("nome", ""))
        return _ok(alunos)

    @Slot(str, result=str)
    def pesquisar_alunos(self, termo):
        termo = (termo or "").strip().lower()
        alunos = db.load("alunos")
        if not termo:
            resultado = alunos
        else:
            resultado = [
                a for a in alunos
                if termo in a.get("nome", "").lower()
                or termo in a.get("id", "").lower()
                or termo in a.get("contactos", {}).get("telefone", "").lower()
            ]
        resultado = sorted(resultado, key=lambda a: a.get("nome", ""))[:50]
        return _ok(resultado)

    @Slot(str, result=str)
    def obter_aluno(self, aluno_id):
        alunos = db.load("alunos")
        for a in alunos:
            if a["id"] == aluno_id:
                return _ok(a)
        return _fail("Aluno não encontrado.")

    def _validar_aluno(self, dados):
        checks = [
            utils.validar_nao_vazio(dados.get("nome"), "Nome"),
            utils.validar_data(dados.get("data_nascimento"), "Data de nascimento"),
            utils.validar_nao_vazio(dados.get("curso_id"), "Curso"),
            utils.validar_mes(dados.get("periodo_inicio"), "Início do período"),
            utils.validar_mes(dados.get("periodo_fim"), "Fim do período"),
            utils.validar_contacto(dados.get("contactos", {}).get("telefone"), "Telefone"),
            utils.validar_email(dados.get("contactos", {}).get("email"), "Email", obrigatorio=False),
        ]
        for erro in checks:
            if erro:
                return erro
        if dados["periodo_fim"] < dados["periodo_inicio"]:
            return "O fim do período não pode ser anterior ao início."
        return None

    @Slot(str, result=str)
    def criar_aluno(self, dados_json):
        if not self._autorizado("matricula"):
            return _fail("Sem permissão.")
        dados = json.loads(dados_json)
        erro = self._validar_aluno(dados)
        if erro:
            return _fail(erro)

        cursos = {c["id"]: c for c in db.load("cursos")}
        curso = cursos.get(dados["curso_id"])
        if not curso:
            return _fail("Curso selecionado não existe.")

        alunos = db.load("alunos")
        novo = {
            "id": db.next_id("AL"),
            "nome": dados["nome"].strip(),
            "data_nascimento": dados["data_nascimento"],
            "curso_id": dados["curso_id"],
            "periodo_inicio": dados["periodo_inicio"],
            "periodo_fim": dados["periodo_fim"],
            "contactos": {
                "telefone": dados.get("contactos", {}).get("telefone", ""),
                "email": dados.get("contactos", {}).get("email", ""),
                "endereco": dados.get("contactos", {}).get("endereco", ""),
            },
            "dados_pessoais": {
                "bi_numero": dados.get("dados_pessoais", {}).get("bi_numero", ""),
                "genero": dados.get("dados_pessoais", {}).get("genero", ""),
                "estado_civil": dados.get("dados_pessoais", {}).get("estado_civil", ""),
                "encarregado_nome": dados.get("dados_pessoais", {}).get("encarregado_nome", ""),
                "encarregado_contacto": dados.get("dados_pessoais", {}).get("encarregado_contacto", ""),
                "observacoes": dados.get("dados_pessoais", {}).get("observacoes", ""),
            },
            "mensalidade_valor": dados.get("mensalidade_valor") or curso.get("mensalidade_padrao", 0),
            "data_matricula": datetime.now().strftime("%Y-%m-%d"),
            "status": "ativo",
        }
        alunos.append(novo)
        db.save("alunos", alunos)
        self._log("criar_aluno", f"{novo['nome']} ({novo['id']})")
        return _ok({"id": novo["id"]})

    @Slot(str, result=str)
    def atualizar_aluno(self, dados_json):
        if not self._autorizado("matricula"):
            return _fail("Sem permissão.")
        dados = json.loads(dados_json)
        erro = self._validar_aluno(dados)
        if erro:
            return _fail(erro)
        alunos = db.load("alunos")
        for a in alunos:
            if a["id"] == dados.get("id"):
                a["nome"] = dados["nome"].strip()
                a["data_nascimento"] = dados["data_nascimento"]
                a["curso_id"] = dados["curso_id"]
                a["periodo_inicio"] = dados["periodo_inicio"]
                a["periodo_fim"] = dados["periodo_fim"]
                a["contactos"] = dados.get("contactos", a["contactos"])
                a["dados_pessoais"] = dados.get("dados_pessoais", a["dados_pessoais"])
                a["mensalidade_valor"] = dados.get("mensalidade_valor", a["mensalidade_valor"])
                db.save("alunos", alunos)
                self._log("atualizar_aluno", f"{a['nome']} ({a['id']})")
                return _ok()
        return _fail("Aluno não encontrado.")

    @Slot(str, result=str)
    def alterar_status_aluno(self, aluno_id, novo_status):
        if not self._autorizado("matricula"):
            return _fail("Sem permissão.")
        if novo_status not in ("ativo", "inativo", "concluido", "trancado"):
            return _fail("Status inválido.")
        alunos = db.load("alunos")
        for a in alunos:
            if a["id"] == aluno_id:
                a["status"] = novo_status
                db.save("alunos", alunos)
                self._log("alterar_status_aluno", f"{a['nome']} -> {novo_status}")
                return _ok()
        return _fail("Aluno não encontrado.")

    # ------------------------------------------------------------------
    # PAGAMENTOS / PROPINAS
    # ------------------------------------------------------------------
    @Slot(str, result=str)
    def situacao_pagamento_aluno(self, aluno_id):
        alunos = {a["id"]: a for a in db.load("alunos")}
        aluno = alunos.get(aluno_id)
        if not aluno:
            return _fail("Aluno não encontrado.")
        pagamentos = [p for p in db.load("pagamentos") if p["aluno_id"] == aluno_id]
        pagamentos.sort(key=lambda p: p["mes_referencia"], reverse=True)
        situacao = utils.situacao_pagamentos(aluno, pagamentos)
        return _ok({
            "aluno": aluno,
            "situacao": situacao,
            "historico": pagamentos,
        })

    @Slot(str, result=str)
    def registar_pagamento(self, dados_json):
        if not self._autorizado("pagamentos"):
            return _fail("Sem permissão.")
        dados = json.loads(dados_json)
        erro = (
            utils.validar_nao_vazio(dados.get("aluno_id"), "Aluno")
            or utils.validar_mes(dados.get("mes_referencia"), "Mês de referência")
            or utils.validar_data(dados.get("data_pagamento"), "Data de pagamento")
        )
        if erro:
            return _fail(erro)
        valor = dados.get("valor")
        if not isinstance(valor, (int, float)) or valor <= 0:
            return _fail("O valor pago deve ser um número maior que zero.")

        alunos = {a["id"]: a for a in db.load("alunos")}
        aluno = alunos.get(dados["aluno_id"])
        if not aluno:
            return _fail("Aluno não encontrado.")

        pagamentos = db.load("pagamentos")
        if any(p["aluno_id"] == aluno["id"] and p["mes_referencia"] == dados["mes_referencia"]
               for p in pagamentos):
            return _fail(f"O mês {dados['mes_referencia']} já foi registado para este aluno.")

        registado_por_nome = self.current_user["nome_completo"] if self.current_user else "Sistema"
        novo = {
            "id": db.next_id("PAG"),
            "aluno_id": aluno["id"],
            "mes_referencia": dados["mes_referencia"],
            "valor": valor,
            "data_pagamento": dados["data_pagamento"],
            "metodo": dados.get("metodo", "numerario"),
            "registado_por": self.current_user["id"] if self.current_user else None,
            "registado_por_nome": registado_por_nome,
            "recibo_path": None,
        }
        pagamentos.append(novo)
        db.save("pagamentos", pagamentos)
        self._log("registar_pagamento", f"{aluno['nome']} - {dados['mes_referencia']} - {valor}")

        # gerar recibo em PDF automaticamente
        try:
            cursos = {c["id"]: c for c in db.load("cursos")}
            curso = cursos.get(aluno.get("curso_id"))
            config = db.load("config")
            caminho = pdf_generator.gerar_recibo_pdf(novo, aluno, curso, config)
            novo["recibo_path"] = caminho
            pagamentos = db.load("pagamentos")
            for p in pagamentos:
                if p["id"] == novo["id"]:
                    p["recibo_path"] = caminho
            db.save("pagamentos", pagamentos)
        except Exception as e:
            return _ok({"id": novo["id"], "recibo_path": None}, aviso=f"Pagamento registado, mas o recibo falhou: {e}")

        return _ok({"id": novo["id"], "recibo_path": novo["recibo_path"]})

    @Slot(str, result=str)
    def abrir_recibo(self, caminho):
        try:
            if sys.platform.startswith("win"):
                os.startfile(caminho)  # noqa
            elif sys.platform == "darwin":
                subprocess.Popen(["open", caminho])
            else:
                subprocess.Popen(["xdg-open", caminho])
            return _ok()
        except Exception as e:
            return _fail(f"Não foi possível abrir o recibo: {e}")

    @Slot(result=str)
    def listar_alunos_em_atraso(self):
        alunos = db.load("alunos")
        pagamentos = db.load("pagamentos")
        cursos = {c["id"]: c for c in db.load("cursos")}
        pagamentos_por_aluno = {}
        for p in pagamentos:
            pagamentos_por_aluno.setdefault(p["aluno_id"], []).append(p)

        resultado = []
        for a in alunos:
            if a.get("status") != "ativo":
                continue
            situacao = utils.situacao_pagamentos(a, pagamentos_por_aluno.get(a["id"], []))
            if situacao["total_em_atraso"] > 0:
                resultado.append({
                    "aluno_id": a["id"],
                    "nome": a["nome"],
                    "curso": cursos.get(a["curso_id"], {}).get("nome", "-"),
                    "meses_em_atraso": situacao["meses_em_atraso"],
                    "total_em_atraso": situacao["total_em_atraso"],
                })
        resultado.sort(key=lambda x: x["total_em_atraso"], reverse=True)
        return _ok(resultado)

    # ------------------------------------------------------------------
    # PROFESSORES
    # ------------------------------------------------------------------
    @Slot(result=str)
    def listar_professores(self):
        return _ok(sorted(db.load("professores"), key=lambda p: p.get("nome", "")))

    @Slot(str, result=str)
    def obter_professor(self, professor_id):
        for p in db.load("professores"):
            if p["id"] == professor_id:
                return _ok(p)
        return _fail("Professor não encontrado.")

    @Slot(str, result=str)
    def criar_professor(self, dados_json):
        if not self._autorizado("professores"):
            return _fail("Sem permissão.")
        dados = json.loads(dados_json)
        erro = utils.validar_nao_vazio(dados.get("nome"), "Nome") or utils.validar_contacto(
            dados.get("contacto"), "Contacto"
        )
        if erro:
            return _fail(erro)
        professores = db.load("professores")
        novo = {
            "id": db.next_id("PROF"),
            "nome": dados["nome"].strip(),
            "contacto": dados.get("contacto", ""),
            "email": dados.get("email", ""),
            "especialidade": dados.get("especialidade", ""),
            "disciplinas": dados.get("disciplinas", []),  # [{disciplina, curso_id}]
            "ativo": True,
        }
        professores.append(novo)
        db.save("professores", professores)
        self._log("criar_professor", novo["nome"])
        return _ok({"id": novo["id"]})

    @Slot(str, result=str)
    def atualizar_professor(self, dados_json):
        if not self._autorizado("professores"):
            return _fail("Sem permissão.")
        dados = json.loads(dados_json)
        professores = db.load("professores")
        for p in professores:
            if p["id"] == dados.get("id"):
                p.update({k: v for k, v in dados.items() if k != "id"})
                db.save("professores", professores)
                self._log("atualizar_professor", p["nome"])
                return _ok()
        return _fail("Professor não encontrado.")

    @Slot(str, result=str)
    def eliminar_professor(self, professor_id):
        if not self._autorizado("professores"):
            return _fail("Sem permissão.")
        professores = db.load("professores")
        novos = [p for p in professores if p["id"] != professor_id]
        db.save("professores", novos)
        self._log("eliminar_professor", professor_id)
        return _ok()

    # ------------------------------------------------------------------
    # PRESENÇAS (funcionalidade extra)
    # ------------------------------------------------------------------
    @Slot(str, result=str)
    def registar_presencas(self, dados_json):
        """dados_json: {curso_id, data, registos: [{aluno_id, presente}]}"""
        if not self._autorizado("presencas"):
            return _fail("Sem permissão.")
        dados = json.loads(dados_json)
        erro = utils.validar_nao_vazio(dados.get("curso_id"), "Curso") or utils.validar_data(
            dados.get("data"), "Data"
        )
        if erro:
            return _fail(erro)
        presencas = db.load("presencas")
        # remove registos anteriores do mesmo curso+data para evitar duplicados
        presencas = [
            pr for pr in presencas
            if not (pr["curso_id"] == dados["curso_id"] and pr["data"] == dados["data"])
        ]
        for reg in dados.get("registos", []):
            presencas.append({
                "id": db.next_id("PRES"),
                "curso_id": dados["curso_id"],
                "aluno_id": reg["aluno_id"],
                "data": dados["data"],
                "presente": bool(reg.get("presente", False)),
            })
        db.save("presencas", presencas)
        self._log("registar_presencas", f"{dados['curso_id']} - {dados['data']}")
        return _ok()

    @Slot(str, str, result=str)
    def obter_presencas(self, curso_id, data):
        presencas = db.load("presencas")
        resultado = [p for p in presencas if p["curso_id"] == curso_id and p["data"] == data]
        return _ok(resultado)

    # ------------------------------------------------------------------
    # PERSONALIZAÇÃO
    # ------------------------------------------------------------------
    @Slot(result=str)
    def obter_config(self):
        cfg = db.load("config")
        if not cfg:
            cfg = DEFAULT_CONFIG
            db.save("config", cfg)
        return _ok(cfg)

    @Slot(str, result=str)
    def atualizar_config(self, dados_json):
        if self.current_user and not self._autorizado("personalizacao"):
            return _fail("Sem permissão.")
        dados = json.loads(dados_json)
        cfg = db.load("config")
        cfg.update(dados)
        db.save("config", cfg)
        self._log("atualizar_config", json.dumps(dados, ensure_ascii=False))
        return _ok(cfg)

    @Slot(result=str)
    def repor_config_padrao(self):
        db.save("config", DEFAULT_CONFIG.copy())
        return _ok(DEFAULT_CONFIG)

    # ------------------------------------------------------------------
    # DASHBOARD / ESTATÍSTICAS
    # ------------------------------------------------------------------
    @Slot(result=str)
    def obter_estatisticas(self):
        alunos = db.load("alunos")
        cursos = db.load("cursos")
        professores = db.load("professores")
        pagamentos = db.load("pagamentos")

        ativos = [a for a in alunos if a.get("status") == "ativo"]
        mes_atual = utils.mes_atual()
        receita_mes = sum(p["valor"] for p in pagamentos if p["mes_referencia"] == mes_atual)

        pagamentos_por_aluno = {}
        for p in pagamentos:
            pagamentos_por_aluno.setdefault(p["aluno_id"], []).append(p)
        alunos_atraso = 0
        for a in ativos:
            situacao = utils.situacao_pagamentos(a, pagamentos_por_aluno.get(a["id"], []))
            if situacao["total_em_atraso"] > 0:
                alunos_atraso += 1

        ocupacao_por_curso = {}
        for a in ativos:
            ocupacao_por_curso[a["curso_id"]] = ocupacao_por_curso.get(a["curso_id"], 0) + 1
        cursos_by_id = {c["id"]: c["nome"] for c in cursos}
        ocupacao = [
            {"curso": cursos_by_id.get(cid, cid), "total": total}
            for cid, total in ocupacao_por_curso.items()
        ]
        ocupacao.sort(key=lambda x: x["total"], reverse=True)

        receita_ultimos_6_meses = []
        from datetime import datetime as dt, timedelta
        cursor = dt.now().replace(day=1)
        meses_seq = []
        for i in range(5, -1, -1):
            ano = cursor.year
            mes = cursor.month - i
            while mes <= 0:
                mes += 12
                ano -= 1
            meses_seq.append(f"{ano}-{mes:02d}")
        for m in meses_seq:
            total = sum(p["valor"] for p in pagamentos if p["mes_referencia"] == m)
            receita_ultimos_6_meses.append({"mes": m, "total": total})

        return _ok({
            "total_alunos_ativos": len(ativos),
            "total_alunos": len(alunos),
            "total_cursos": len(cursos),
            "total_professores": len(professores),
            "receita_mes_atual": receita_mes,
            "alunos_em_atraso": alunos_atraso,
            "ocupacao_por_curso": ocupacao,
            "receita_ultimos_6_meses": receita_ultimos_6_meses,
        })

    # ------------------------------------------------------------------
    # AUDITORIA
    # ------------------------------------------------------------------
    @Slot(result=str)
    def listar_auditoria(self):
        if not self._autorizado("auditoria"):
            return _fail("Sem permissão.")
        log = db.load("auditoria")
        return _ok(list(reversed(log))[:300])

    # ------------------------------------------------------------------
    # RELATÓRIOS / EXPORTAÇÃO
    # ------------------------------------------------------------------
    @Slot(result=str)
    def exportar_relatorio_alunos(self):
        if not self._autorizado("relatorios"):
            return _fail("Sem permissão.")
        alunos = db.load("alunos")
        cursos_by_id = {c["id"]: c for c in db.load("cursos")}
        path = exports.exportar_alunos(alunos, cursos_by_id)
        self._log("exportar_relatorio_alunos", path)
        return _ok({"path": path})

    @Slot(result=str)
    def exportar_relatorio_pagamentos(self):
        if not self._autorizado("relatorios"):
            return _fail("Sem permissão.")
        pagamentos = db.load("pagamentos")
        alunos_by_id = {a["id"]: a for a in db.load("alunos")}
        path = exports.exportar_pagamentos(pagamentos, alunos_by_id)
        self._log("exportar_relatorio_pagamentos", path)
        return _ok({"path": path})

    @Slot(result=str)
    def exportar_relatorio_atrasos(self):
        if not self._autorizado("relatorios"):
            return _fail("Sem permissão.")
        atrasos_json = json.loads(self.listar_alunos_em_atraso())
        path = exports.exportar_atrasos(atrasos_json.get("data", []))
        self._log("exportar_relatorio_atrasos", path)
        return _ok({"path": path})

    @Slot(str, result=str)
    def abrir_pasta(self, caminho):
        try:
            pasta = caminho if os.path.isdir(caminho) else os.path.dirname(caminho)
            if sys.platform.startswith("win"):
                os.startfile(pasta)  # noqa
            elif sys.platform == "darwin":
                subprocess.Popen(["open", pasta])
            else:
                subprocess.Popen(["xdg-open", pasta])
            return _ok()
        except Exception as e:
            return _fail(str(e))

    # ------------------------------------------------------------------
    # BACKUP MANUAL
    # ------------------------------------------------------------------
    @Slot(result=str)
    def criar_backup_manual(self):
        if self.current_user and self.current_user["role"] != "admin":
            return _fail("Sem permissão.")
        path = db.criar_backup_manual_completo()
        self._log("backup_manual", path)
        return _ok({"path": path})

    # ------------------------------------------------------------------
    # BUSCA GLOBAL
    # ------------------------------------------------------------------
    @Slot(str, result=str)
    def busca_global(self, termo):
        termo = (termo or "").strip().lower()
        if not termo:
            return _ok({"alunos": [], "professores": [], "cursos": []})
        alunos = [a for a in db.load("alunos") if termo in a.get("nome", "").lower() or termo in a["id"].lower()][:10]
        professores = [p for p in db.load("professores") if termo in p.get("nome", "").lower()][:10]
        cursos = [c for c in db.load("cursos") if termo in c.get("nome", "").lower()][:10]
        return _ok({"alunos": alunos, "professores": professores, "cursos": cursos})
