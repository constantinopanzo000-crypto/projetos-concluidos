"""
exports.py
Exportação de relatórios para Excel (.xlsx) usando openpyxl.
"""

from pathlib import Path
from datetime import datetime

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter

BASE_DIR = Path(__file__).resolve().parent
EXPORTS_DIR = BASE_DIR / "relatorios_exportados"
EXPORTS_DIR.mkdir(exist_ok=True)

HEADER_FILL = PatternFill(start_color="1E3A5F", end_color="1E3A5F", fill_type="solid")
HEADER_FONT = Font(color="FFFFFF", bold=True)


def _autofit(ws):
    for col_cells in ws.columns:
        length = max(len(str(c.value)) if c.value is not None else 0 for c in col_cells)
        ws.column_dimensions[get_column_letter(col_cells[0].column)].width = min(max(length + 3, 10), 45)


def _write_sheet(ws, headers, rows):
    ws.append(headers)
    for cell in ws[1]:
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.alignment = Alignment(horizontal="center")
    for row in rows:
        ws.append(row)
    _autofit(ws)


def exportar_alunos(alunos: list, cursos_by_id: dict) -> str:
    wb = Workbook()
    ws = wb.active
    ws.title = "Alunos"
    headers = ["N.º Matrícula", "Nome", "Data Nasc.", "Curso", "Início", "Fim",
               "Telefone", "Email", "Status"]
    rows = []
    for a in alunos:
        curso = cursos_by_id.get(a.get("curso_id"), {})
        rows.append([
            a.get("id"), a.get("nome"), a.get("data_nascimento"),
            curso.get("nome", "-"), a.get("periodo_inicio"), a.get("periodo_fim"),
            a.get("contactos", {}).get("telefone", ""), a.get("contactos", {}).get("email", ""),
            a.get("status", ""),
        ])
    _write_sheet(ws, headers, rows)
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    path = EXPORTS_DIR / f"alunos_{ts}.xlsx"
    wb.save(path)
    return str(path)


def exportar_pagamentos(pagamentos: list, alunos_by_id: dict) -> str:
    wb = Workbook()
    ws = wb.active
    ws.title = "Pagamentos"
    headers = ["N.º Recibo", "Aluno", "Mês Ref.", "Valor", "Data Pagamento", "Método", "Registado Por"]
    rows = []
    for p in pagamentos:
        aluno = alunos_by_id.get(p.get("aluno_id"), {})
        rows.append([
            p.get("id"), aluno.get("nome", "-"), p.get("mes_referencia"),
            p.get("valor"), p.get("data_pagamento"), p.get("metodo"),
            p.get("registado_por_nome", ""),
        ])
    _write_sheet(ws, headers, rows)
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    path = EXPORTS_DIR / f"pagamentos_{ts}.xlsx"
    wb.save(path)
    return str(path)


def exportar_atrasos(lista_atrasos: list) -> str:
    """lista_atrasos: [{aluno, curso, meses_em_atraso, total_em_atraso}, ...]"""
    wb = Workbook()
    ws = wb.active
    ws.title = "Propinas em Atraso"
    headers = ["N.º Matrícula", "Nome", "Curso", "Meses em Atraso", "Qtd."]
    rows = []
    for item in lista_atrasos:
        rows.append([
            item["aluno_id"], item["nome"], item["curso"],
            ", ".join(item["meses_em_atraso"]), item["total_em_atraso"],
        ])
    _write_sheet(ws, headers, rows)
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    path = EXPORTS_DIR / f"atrasos_{ts}.xlsx"
    wb.save(path)
    return str(path)
