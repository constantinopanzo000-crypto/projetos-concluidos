"""
pdf_generator.py
Gera o recibo em PDF de cada pagamento registado, usando reportlab.
"""

from pathlib import Path
from datetime import datetime

from reportlab.lib.pagesizes import A5
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable,
)

BASE_DIR = Path(__file__).resolve().parent
RECIBOS_DIR = BASE_DIR / "recibos"
RECIBOS_DIR.mkdir(exist_ok=True)


def gerar_recibo_pdf(pagamento: dict, aluno: dict, curso: dict, config: dict) -> str:
    """Cria o PDF do recibo e devolve o caminho do ficheiro gerado."""
    RECIBOS_DIR.mkdir(exist_ok=True)
    filename = f"{pagamento['id']}.pdf"
    path = RECIBOS_DIR / filename

    cor_hex = config.get("cor_primaria", "#1E3A5F")
    cor_primaria = colors.HexColor(cor_hex)
    nome_centro = config.get("nome_centro", "Centro de Formação")
    moeda = config.get("moeda", "Kz")

    doc = SimpleDocTemplate(
        str(path), pagesize=A5,
        topMargin=14 * mm, bottomMargin=14 * mm,
        leftMargin=14 * mm, rightMargin=14 * mm,
        title=f"Recibo {pagamento['id']}",
    )

    styles = getSampleStyleSheet()
    titulo_style = ParagraphStyle(
        "TituloCentro", parent=styles["Heading1"], fontSize=15,
        textColor=cor_primaria, spaceAfter=2, leading=18,
    )
    sub_style = ParagraphStyle(
        "Sub", parent=styles["Normal"], fontSize=9, textColor=colors.grey,
    )
    recibo_titulo_style = ParagraphStyle(
        "ReciboTitulo", parent=styles["Heading2"], fontSize=13,
        alignment=1, spaceBefore=10, spaceAfter=10, textColor=colors.HexColor("#1B1F27"),
    )
    label_style = ParagraphStyle("Label", parent=styles["Normal"], fontSize=10, leading=15)
    footer_style = ParagraphStyle(
        "Footer", parent=styles["Normal"], fontSize=8, textColor=colors.grey, alignment=1,
    )

    story = []
    story.append(Paragraph(nome_centro, titulo_style))
    story.append(Paragraph("Comprovativo de Pagamento de Propina", sub_style))
    story.append(Spacer(1, 6))
    story.append(HRFlowable(width="100%", thickness=1.2, color=cor_primaria))
    story.append(Paragraph(f"RECIBO N.º {pagamento['id']}", recibo_titulo_style))

    dados_tbl = [
        ["Aluno:", aluno.get("nome", "-")],
        ["N.º de Matrícula:", aluno.get("id", "-")],
        ["Curso:", curso.get("nome", "-") if curso else "-"],
        ["Mês de referência:", pagamento.get("mes_referencia", "-")],
        ["Data de pagamento:", pagamento.get("data_pagamento", "-")],
        ["Método:", pagamento.get("metodo", "-").capitalize()],
    ]
    t = Table(dados_tbl, colWidths=[45 * mm, 85 * mm])
    t.setStyle(TableStyle([
        ("FONTSIZE", (0, 0), (-1, -1), 10),
        ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 2),
        ("TEXTCOLOR", (0, 0), (0, -1), colors.HexColor("#555555")),
    ]))
    story.append(t)
    story.append(Spacer(1, 10))

    valor_tbl = Table(
        [["Valor pago", f"{pagamento['valor']:,.2f} {moeda}".replace(",", " ")]],
        colWidths=[65 * mm, 65 * mm],
    )
    valor_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#F1F4F8")),
        ("FONTNAME", (0, 0), (-1, -1), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 12),
        ("ALIGN", (1, 0), (1, 0), "RIGHT"),
        ("BOX", (0, 0), (-1, -1), 0.75, cor_primaria),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
        ("LEFTPADDING", (0, 0), (-1, -1), 10),
        ("RIGHTPADDING", (0, 0), (-1, -1), 10),
    ]))
    story.append(valor_tbl)
    story.append(Spacer(1, 18))

    story.append(Paragraph(
        f"Registado por: {pagamento.get('registado_por_nome', '-')}", label_style
    ))
    story.append(Spacer(1, 20))
    story.append(HRFlowable(width="100%", thickness=0.5, color=colors.HexColor("#CCCCCC")))
    story.append(Spacer(1, 4))
    story.append(Paragraph(
        f"Documento gerado automaticamente em "
        f"{datetime.now().strftime('%d/%m/%Y %H:%M')}. Este recibo é válido sem assinatura.",
        footer_style,
    ))

    doc.build(story)
    return str(path)
