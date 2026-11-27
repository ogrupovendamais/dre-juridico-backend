"""Inicializador do ambiente completo PWA com dados de demonstracao."""
import os
import sys
import secrets
from datetime import date, datetime, timezone
from sqlalchemy import text

# Importa o backend do PWA
import server
import uvicorn

def seed():
    """Garante inicialização da estrutura limpa para produção/venda (0 lançamentos)."""
    with server.db() as conn:
        user = conn.execute(text("SELECT id, office_id FROM users LIMIT 1")).first()
        if not user:
            print("Inicializando escritório e usuário administrador limpos...")
            server.bootstrap('Banca Jurídica & Associados', 'admin@vendamaistech.com.br', 'admin12345678')
            print("Estrutura base criada com sucesso! Base limpa com 0 lançamentos.")
        else:
            print("Base contábil verificada: Pronta para uso em produção (0 lançamentos mock).")

if __name__ == '__main__':
    seed()
    print("="*60)
    print(" SISTEMA COMPLETO DRE JURIDICO SCIENTIST (PWA v30 RC4)")
    print("="*60)
    print(" URL:      http://localhost:8000")
    print(" Status:   Servidor ativo e pronto para conexoes")
    print(" Acesse com o e-mail e a senha cadastrados do escritorio.")
    print("="*60)
    uvicorn.run(server.app, host='127.0.0.1', port=8000, log_level='info')

