const fs = require('fs');
const path = require('path');
const { Sequelize } = require('sequelize');
const { parse } = require('csv-parse/sync');
require('dotenv').config();

const banco = require('../bd/conexao');

async function importar() {
    let Model;

    // Tenta carregar o modelo evolucao_mensal_cisp
    try {
        Model = require('../bd/modelos/evolucao_mensal_cisp');
    } catch (erro) {
        console.error(`Não foi possível carregar o modelo "evolucao_mensal_cisp":`, erro);
        process.exitCode = 1;
        return;
    }

    // Caminho para o arquivo CSV, deve estar no diretório raíz
    const caminhoCsv = path.join(__dirname, '../feminicidio_mensal_cisp.csv');
    const conteudo = fs.readFileSync(caminhoCsv, 'utf8');

    // Detecta o delimitador automaticamente (';' ou ',')
    const primeiraLinha = conteudo.split(/\r?\n/, 1)[0] || '';
    const delimitador = (primeiraLinha.split(';').length > primeiraLinha.split(',').length) ? ';' : ',';

    // Coleta as linhas do CSV
    const linhas = parse(conteudo, {
        columns: true,
        skip_empty_lines: true,
        bom: true,
        delimiter: delimitador,
        trim: true
    });

    if (linhas.length === 0) {
        console.log('Nenhuma linha encontrada no CSV.');
        return;
    }

    const registros = linhas.map(linha => ({
            ano: Number(linha.ano),
            mes: Number(linha.mes),
            cisp: Number(linha.id_cisp),
            feminicidio: Number(linha.quantidade_morte_feminicidio || 0),
            tent_feminicidio: Number(linha.quantidade_tentativa_feminicidio || 0)
        }))
        .filter(r => !Number.isNaN(r.ano) && !Number.isNaN(r.mes) && !Number.isNaN(r.cisp));

    // Cria uma transação para evitar inconsistências caso ocorra algum erro durante a importação
    const transaction = await banco.transaction();

    try {
        // Tabela temporária para guardar os dados do novo CSV antes de inserir na tabela principal
        await banco.query(`
            CREATE TEMP TABLE temp (
                ano SMALLINT,
                mes SMALLINT,
                cisp SMALLINT,
                feminicidio SMALLINT,
                tent_feminicidio SMALLINT
            ) ON COMMIT DROP;`, {transaction});
        
        // Envia os dados todos de uma vez para a tabela temporária
        await banco.getQueryInterface().bulkInsert('temp', registros, { transaction });

        // Atualiza a tabela principal
        await banco.query(`
            UPDATE evolucao_mensal_cisp AS e
            SET
                feminicidio = t.feminicidio,
                tentativa_feminicidio = t.tent_feminicidio,
                taxa_feminicidio = CASE
                    WHEN e.pop_circ IS NOT NULL AND e.pop_circ > 0 THEN t.feminicidio * 100000.0 / e.pop_circ
                    ELSE 0
                END
            FROM temp AS t
            WHERE e.ano = t.ano AND e.mes = t.mes AND e.cisp = t.cisp;
        `, { transaction });

        await transaction.commit();
        console.log(`\nImportação concluída: ${registros.length} registros.`);
        
        
        } catch (erro) {
            await transaction.rollback();
            console.error('Falha na importação:', erro);
            process.exitCode = 1;
    }

}

importar()
    .finally(async () => {
    await banco.close();
    });