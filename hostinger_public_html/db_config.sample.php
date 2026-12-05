<?php
/**
 * Configuração do Banco de Dados MySQL (Hostinger)
 * ------------------------------------------------
 * Por padrão, o sistema funciona imediatamente usando SQLite protegido em /storage/dre_database.sqlite.
 * Para usar MySQL da Hostinger:
 *   1. Copie este arquivo para "db_config.php" na mesma pasta do proxy.php.
 *   2. Preencha as credenciais do banco criado no hPanel da Hostinger.
 *   3. As tabelas serão criadas automaticamente na primeira requisição.
 */

return [
    'driver'   => 'mysql', // 'mysql' ou 'sqlite'
    'host'     => 'localhost',
    'port'     => 3306,
    'database' => 'u000000000_dre_juridico',
    'username' => 'u000000000_dre_user',
    'password' => 'SUA_SENHA_MYSQL_AQUI',
    'charset'  => 'utf8mb4',
    // Opcional: SMTP autenticado para disparo de convites (ex.: smtp.hostinger.com)
    'smtp' => [
        'host'      => '', // ex.: smtp.hostinger.com
        'port'      => 465,
        'user'      => '', // ex.: contato@seudominio.com.br
        'pass'      => '',
        'from'      => '',
        'from_name' => 'DRE Jurídico',
    ],
];
