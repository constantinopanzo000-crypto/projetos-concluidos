"""
utils.py
Funções auxiliares: validação de campos e lógica de cálculo de mensalidades/atrasos.
"""

import re
from datetime import datetime


def validar_nao_vazio(valor, nome_campo):
    if valor is None or str(valor).strip() == "":
        return f"O campo '{nome_campo}' é obrigatório."
    return None


def validar_data(valor, nome_campo):
    if not valor:
        return f"O campo '{nome_campo}' é obrigatório."
    try:
        datetime.strptime(valor, "%Y-%m-%d")
    except ValueError:
        return f"O campo '{nome_campo}' deve ser uma data válida (AAAA-MM-DD)."
    return None


def validar_mes(valor, nome_campo):
    if not valor:
        return f"O campo '{nome_campo}' é obrigatório."
    try:
        datetime.strptime(valor, "%Y-%m")
    except ValueError:
        return f"O campo '{nome_campo}' deve estar no formato AAAA-MM."
    return None


def validar_contacto(valor, nome_campo):
    if not valor:
        return f"O campo '{nome_campo}' é obrigatório."
    if not re.match(r"^[0-9+\s()-]{6,20}$", str(valor)):
        return f"O campo '{nome_campo}' parece inválido."
    return None


def validar_email(valor, nome_campo, obrigatorio=False):
    if not valor:
        return f"O campo '{nome_campo}' é obrigatório." if obrigatorio else None
    if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", str(valor)):
        return f"O campo '{nome_campo}' deve ser um email válido."
    return None


def meses_entre(mes_inicio: str, mes_fim: str):
    """Retorna lista de meses (AAAA-MM) entre mes_inicio e mes_fim, inclusive."""
    inicio = datetime.strptime(mes_inicio, "%Y-%m")
    fim = datetime.strptime(mes_fim, "%Y-%m")
    meses = []
    atual = inicio
    while atual <= fim:
        meses.append(atual.strftime("%Y-%m"))
        if atual.month == 12:
            atual = atual.replace(year=atual.year + 1, month=1)
        else:
            atual = atual.replace(month=atual.month + 1)
    return meses


def mes_atual() -> str:
    return datetime.now().strftime("%Y-%m")


def situacao_pagamentos(aluno: dict, pagamentos_aluno: list):
    """
    Calcula a situação de pagamento de um aluno:
    - meses_esperados: todos os meses do período de matrícula até ao mês atual (ou fim do curso)
    - meses_pagos: meses já com pagamento registado
    - meses_em_atraso: meses esperados sem pagamento, já vencidos
    """
    inicio = aluno["periodo_inicio"]
    fim = aluno["periodo_fim"]
    hoje = mes_atual()
    limite = min(fim, hoje)
    if limite < inicio:
        meses_esperados = []
    else:
        meses_esperados = meses_entre(inicio, limite)

    meses_pagos = sorted({p["mes_referencia"] for p in pagamentos_aluno})
    meses_em_atraso = [m for m in meses_esperados if m not in meses_pagos]

    return {
        "meses_esperados": meses_esperados,
        "meses_pagos": meses_pagos,
        "meses_em_atraso": meses_em_atraso,
        "total_em_atraso": len(meses_em_atraso),
        "em_dia": len(meses_em_atraso) == 0,
    }
