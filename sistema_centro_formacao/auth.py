"""
auth.py
Autenticação e controlo de permissões (Admin / Secretaria / Professor).
Passwords nunca são guardadas em texto simples: usa PBKDF2-HMAC-SHA256 com salt único.
"""

import hashlib
import os
import secrets
from datetime import datetime

import database as db

ROLES = ("admin", "secretaria", "professor")

# Permissões por secção do sistema. Usado pelo frontend para mostrar/esconder
# abas e pelo backend para bloquear ações não autorizadas.
PERMISSOES = {
    "admin": {
        "dashboard", "matricula", "pagamentos", "professores", "cursos",
        "personalizacao", "utilizadores", "presencas", "relatorios", "auditoria",
    },
    "secretaria": {
        "dashboard", "matricula", "pagamentos", "professores", "cursos",
        "presencas", "relatorios",
    },
    "professor": {
        "dashboard", "presencas",
    },
}


def _hash_password(password: str, salt: str = None) -> tuple:
    if salt is None:
        salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 200_000)
    return dk.hex(), salt


def verify_password(password: str, hash_hex: str, salt: str) -> bool:
    check, _ = _hash_password(password, salt)
    return secrets.compare_digest(check, hash_hex)


def ensure_admin_seed():
    """Cria um utilizador admin padrão se não existir nenhum utilizador ainda."""
    users = db.load("utilizadores")
    if not users:
        pwd_hash, salt = _hash_password("admin123")
        admin = {
            "id": db.next_id("USR"),
            "username": "admin",
            "nome_completo": "Administrador",
            "password_hash": pwd_hash,
            "salt": salt,
            "role": "admin",
            "ativo": True,
            "professor_id": None,
            "criado_em": datetime.now().isoformat(timespec="seconds"),
        }
        users.append(admin)
        db.save("utilizadores", users)


def autenticar(username: str, password: str):
    users = db.load("utilizadores")
    username = (username or "").strip().lower()
    for u in users:
        if u["username"].lower() == username:
            if not u.get("ativo", True):
                return {"success": False, "message": "Esta conta está desativada."}
            if verify_password(password, u["password_hash"], u["salt"]):
                db.registar_auditoria(u["nome_completo"], "login", f"utilizador {u['username']}")
                return {
                    "success": True,
                    "user": {
                        "id": u["id"],
                        "username": u["username"],
                        "nome_completo": u["nome_completo"],
                        "role": u["role"],
                        "professor_id": u.get("professor_id"),
                        "permissoes": sorted(list(PERMISSOES.get(u["role"], set()))),
                    },
                }
            return {"success": False, "message": "Password incorreta."}
    return {"success": False, "message": "Utilizador não encontrado."}


def tem_permissao(role: str, seccao: str) -> bool:
    return seccao in PERMISSOES.get(role, set())
