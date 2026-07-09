"""
database.py
Camada de persistência em JSON para o Sistema de Gestão de Centro de Formação.

Cada "coleção" (alunos, professores, cursos, pagamentos, utilizadores, config,
auditoria, presencas) é guardada num ficheiro .json dentro de /db.

Escrita é sempre atómica (escreve em ficheiro temporário e substitui) para evitar
corrupção em caso de falha a meio da gravação. Um backup datado é criado antes de
cada gravação (mantendo os últimos N backups por coleção).
"""

import json
import os
import shutil
import threading
from datetime import datetime
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DB_DIR = BASE_DIR / "db"
BACKUP_DIR = DB_DIR / "backups"
MAX_BACKUPS_PER_COLLECTION = 20

_lock = threading.RLock()

COLLECTIONS_DEFAULTS = {
    "alunos": [],
    "professores": [],
    "cursos": [],
    "pagamentos": [],
    "utilizadores": [],
    "config": {},
    "auditoria": [],
    "presencas": [],
    "contadores": {},
}


def _path(collection: str) -> Path:
    return DB_DIR / f"{collection}.json"


def ensure_db():
    """Garante que a pasta db/ e todos os ficheiros de coleção existem."""
    DB_DIR.mkdir(parents=True, exist_ok=True)
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    for name, default in COLLECTIONS_DEFAULTS.items():
        p = _path(name)
        if not p.exists():
            _write_raw(name, default)


def _write_raw(collection: str, data):
    p = _path(collection)
    tmp = p.with_suffix(".tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    os.replace(tmp, p)  # substituição atómica


def _backup(collection: str):
    p = _path(collection)
    if not p.exists():
        return
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    dest = BACKUP_DIR / f"{collection}_{ts}.json"
    try:
        shutil.copy2(p, dest)
    except Exception:
        pass
    # limpar backups antigos, manter só os últimos N
    backups = sorted(BACKUP_DIR.glob(f"{collection}_*.json"))
    if len(backups) > MAX_BACKUPS_PER_COLLECTION:
        for old in backups[: len(backups) - MAX_BACKUPS_PER_COLLECTION]:
            try:
                old.unlink()
            except Exception:
                pass


def load(collection: str):
    with _lock:
        ensure_db()
        p = _path(collection)
        try:
            with open(p, "r", encoding="utf-8") as f:
                return json.load(f)
        except (json.JSONDecodeError, FileNotFoundError):
            # ficheiro corrompido ou em falta -> tenta restaurar do backup mais recente
            backups = sorted(BACKUP_DIR.glob(f"{collection}_*.json"), reverse=True)
            if backups:
                try:
                    with open(backups[0], "r", encoding="utf-8") as f:
                        data = json.load(f)
                    _write_raw(collection, data)
                    return data
                except Exception:
                    pass
            default = COLLECTIONS_DEFAULTS.get(collection, [])
            _write_raw(collection, default)
            return default


def save(collection: str, data):
    with _lock:
        _backup(collection)
        _write_raw(collection, data)


def next_id(prefix: str) -> str:
    """Gera um ID sequencial legível, ex: AL-2026-0001, PAG-000123."""
    with _lock:
        counters = load("contadores")
        year = datetime.now().year
        key = f"{prefix}-{year}" if prefix in ("AL", "MAT") else prefix
        counters[key] = counters.get(key, 0) + 1
        seq = counters[key]
        save("contadores", counters)
        if prefix in ("AL",):
            return f"AL-{year}-{seq:04d}"
        if prefix == "PAG":
            return f"PAG-{seq:06d}"
        if prefix == "PROF":
            return f"PROF-{seq:04d}"
        if prefix == "CUR":
            return f"CUR-{seq:04d}"
        if prefix == "USR":
            return f"USR-{seq:04d}"
        if prefix == "PRES":
            return f"PRES-{seq:06d}"
        return f"{prefix}-{seq:06d}"


def registar_auditoria(user_nome: str, acao: str, detalhes: str = ""):
    with _lock:
        log = load("auditoria")
        log.append(
            {
                "timestamp": datetime.now().isoformat(timespec="seconds"),
                "utilizador": user_nome,
                "acao": acao,
                "detalhes": detalhes,
            }
        )
        # manter só os últimos 5000 registos para não crescer indefinidamente
        if len(log) > 5000:
            log = log[-5000:]
        save("auditoria", log)


def criar_backup_manual_completo() -> str:
    """Cria uma cópia de segurança completa de toda a base de dados num ZIP."""
    with _lock:
        ts = datetime.now().strftime("%Y%m%d_%H%M%S")
        dest_dir = BACKUP_DIR / f"completo_{ts}"
        dest_dir.mkdir(parents=True, exist_ok=True)
        for name in COLLECTIONS_DEFAULTS.keys():
            p = _path(name)
            if p.exists():
                shutil.copy2(p, dest_dir / p.name)
        zip_path = shutil.make_archive(str(BACKUP_DIR / f"backup_completo_{ts}"), "zip", dest_dir)
        shutil.rmtree(dest_dir, ignore_errors=True)
        return zip_path
