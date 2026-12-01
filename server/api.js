const express = require('express');
const api = express.Router();
const Ocorrencias_tiroteio = require('../bd/modelos/ocorrencias_tiroteio');
const Evolucao_mensal_cisp = require('../bd/modelos/evolucao_mensal_cisp');
const Base_municipio_mensal = require('../bd/modelos/base_municipio_mensal');
const Armas_apreendidas_cisp = require('../bd/modelos/armas_apreendidas_cisp');
const { Sequelize } = require('sequelize');

const CACHE_TTL = 60 * 60 * 1000;

// Caches por rota (chaveados pelo intervalo inicio-fim)
let MapaTiroteiosCache = null;
const MapaRoubosCache = {};
const MapaHomiCache = {};
const MapaFurtosCache = {};
const MapaFeminicidioCache = {};
const MapaArmasCache = {};
const MapaDrogasCache = {};

const RankingRoubosCache = {};
const RankingHomiCache = {};
const RankingFurtosCache = {};
const RankingFeminicidioCache = {};
const RankingDrogasCache = {};

function criarFiltroAno(query) {
    const { inicio, fim } = query;
    const cacheKey = `${inicio || 'null'}-${fim || 'null'}`;
    const where = {};

    if (inicio && fim) {
        where.ano = { [Sequelize.Op.between]: [Number(inicio), Number(fim)] };
    } else if (inicio) {
        where.ano = { [Sequelize.Op.gte]: Number(inicio) };
    } else if (fim) {
        where.ano = { [Sequelize.Op.lte]: Number(fim) };
    }

    return { cacheKey, where };
}

function filtrarAPartirDoPrimeiroRegistro(registros) {
    const primeiroAno = registros
        .filter(r => r.total > 0)
        .reduce((min, r) => Math.min(min, r.ano), Infinity);

    const filtrados = Number.isFinite(primeiroAno)
        ? registros.filter(r => r.ano >= primeiroAno)
        : registros;

    const anos = [...new Set(filtrados.map(r => r.ano))].sort((a, b) => a - b);
    return { anos, registros: filtrados };
}

api.get('/ping', (req, res) => {
    res.json({ message: 'pong' });
});

// ==========================================
// TIROTEIOS
// ==========================================
api.get('/tiroteios/ocorrencias_mapa', async (req, res) => {
    if (MapaTiroteiosCache && Date.now() - MapaTiroteiosCache.timestamp < CACHE_TTL) {
        return res.json(MapaTiroteiosCache);
    }

    const ocorrencias = await Ocorrencias_tiroteio.findAll({
        attributes: ['latitude', 'longitude', 'ano'],
        raw: true
    });

    const pontosPorAno = {};
    const conjuntoAnos = new Set();

    for (const ponto of ocorrencias) {
        if (!ponto.latitude || !ponto.longitude || !ponto.ano) continue;
        const ano = Number(ponto.ano);
        conjuntoAnos.add(ano);
        (pontosPorAno[ano] ||= []).push([Number(ponto.latitude), Number(ponto.longitude)]);
    }

    MapaTiroteiosCache = {
        timestamp: Date.now(),
        anos: Array.from(conjuntoAnos).sort((a, b) => a - b),
        pontosPorAno
    };
    return res.json(MapaTiroteiosCache);
});

// ==========================================
// MAPAS E EVOLUÇÃO POR CISP
// ==========================================

// Roubos por CISP e ano
// Exemplo: /api/roubos/roubo_acumulado?inicio=2010&fim=2020
api.get('/roubos/roubo_acumulado', async (req, res) => {
    const { cacheKey, where } = criarFiltroAno(req.query);
    try {
        if (MapaRoubosCache[cacheKey] && Date.now() - MapaRoubosCache[cacheKey].timestamp < CACHE_TTL) {
            return res.json(MapaRoubosCache[cacheKey]);
        }

        const linhas = await Evolucao_mensal_cisp.findAll({
            attributes: [
                'cisp',
                'ano',
                [Sequelize.fn('SUM', Sequelize.col('total_roubos')), 'total'],
                [Sequelize.fn('AVG', Sequelize.col('pop_circ')), 'pop_circ'],
                [Sequelize.fn('SUM', Sequelize.col('taxa_total_roubos')), 'taxa']
            ],
            where,
            group: ['cisp', 'ano'],
            order: [['ano', 'ASC']],
            raw: true
        });

        const registros = linhas.map(r => {
            const total = Number(r.total) || 0;
            const pop = Number(r.pop_circ) || 0;
            const taxa = Number(r.taxa) || 0;
            return {
                cisp: r.cisp,
                ano: Number(r.ano),
                total,
                taxa: Number(taxa.toFixed(2)),
                pop_circ: pop > 0 ? Number(pop.toFixed(2)) : null
            };
        });

        const { anos, registros: filtrados } = filtrarAPartirDoPrimeiroRegistro(registros);
        MapaRoubosCache[cacheKey] = { timestamp: Date.now(), anos, registros: filtrados };
        return res.json(MapaRoubosCache[cacheKey]);
    } catch (error) {
        console.error('Erro ao buscar dados de roubos:', error);
        res.status(500).json({ error: 'Erro ao buscar dados de roubos' });
    }
});

// Homicídios por CISP e ano
// Exemplo: /api/roubos/total_homicidios?inicio=2010&fim=2020
api.get('/roubos/total_homicidios', async (req, res) => {
    const { cacheKey, where } = criarFiltroAno(req.query);
    try {
        if (MapaHomiCache[cacheKey] && Date.now() - MapaHomiCache[cacheKey].timestamp < CACHE_TTL) {
            return res.json(MapaHomiCache[cacheKey]);
        }

        const linhas = await Evolucao_mensal_cisp.findAll({
            attributes: [
                'cisp',
                'ano',
                [Sequelize.literal('SUM(hom_doloso) + SUM(hom_por_interv_policial) + SUM(hom_culposo)'), 'total'],
                [Sequelize.fn('AVG', Sequelize.col('pop_circ')), 'pop_circ']
            ],
            where,
            group: ['cisp', 'ano'],
            order: [['ano', 'ASC']],
            raw: true
        });

        const registros = linhas.map(r => {
            const total = Number(r.total) || 0;
            const pop = Number(r.pop_circ) || 0;
            const taxa = pop > 0 ? (total / pop) * 100000 : 0;
            return {
                cisp: r.cisp,
                ano: Number(r.ano),
                total,
                taxa: Number(taxa.toFixed(2)),
                pop_circ: pop > 0 ? Number(pop.toFixed(2)) : null
            };
        });

        const { anos, registros: filtrados } = filtrarAPartirDoPrimeiroRegistro(registros);
        MapaHomiCache[cacheKey] = { timestamp: Date.now(), anos, registros: filtrados };
        return res.json(MapaHomiCache[cacheKey]);
    } catch (error) {
        console.error('Erro ao buscar dados de homicídios:', error);
        res.status(500).json({ error: 'Erro ao buscar dados de homicídios' });
    }
});

// Furtos por CISP e ano
// Exemplo: /api/furtos/total_furtos?inicio=2010&fim=2020
api.get('/furtos/total_furtos', async (req, res) => {
    const { cacheKey, where } = criarFiltroAno(req.query);
    try {
        if (MapaFurtosCache[cacheKey] && Date.now() - MapaFurtosCache[cacheKey].timestamp < CACHE_TTL) {
            return res.json(MapaFurtosCache[cacheKey]);
        }

        const linhas = await Evolucao_mensal_cisp.findAll({
            attributes: [
                'cisp',
                'ano',
                [Sequelize.fn('SUM', Sequelize.col('total_furtos')), 'total'],
                [Sequelize.fn('AVG', Sequelize.col('pop_circ')), 'pop_circ'],
                [Sequelize.fn('SUM', Sequelize.col('taxa_total_furtos')), 'taxa']
            ],
            where,
            group: ['cisp', 'ano'],
            order: [['ano', 'ASC']],
            raw: true
        });

        const registros = linhas.map(r => {
            const total = Number(r.total) || 0;
            const pop = Number(r.pop_circ) || 0;
            const taxa = Number(r.taxa) || 0;
            return {
                cisp: r.cisp,
                ano: Number(r.ano),
                total,
                taxa: Number(taxa.toFixed(2)),
                pop_circ: pop > 0 ? Number(pop.toFixed(2)) : null
            };
        });

        const { anos, registros: filtrados } = filtrarAPartirDoPrimeiroRegistro(registros);
        MapaFurtosCache[cacheKey] = { timestamp: Date.now(), anos, registros: filtrados };
        return res.json(MapaFurtosCache[cacheKey]);
    } catch (error) {
        console.error('Erro ao buscar dados de furtos:', error);
        res.status(500).json({ error: 'Erro ao buscar dados de furtos' });
    }
});

// Feminicídio por CISP e ano
// Exemplo: /api/feminicidio/total_feminicidio?inicio=2024&fim=2026
api.get('/feminicidio/total_feminicidio', async (req, res) => {
    const { cacheKey, where } = criarFiltroAno(req.query);
    try {
        if (MapaFeminicidioCache[cacheKey] && Date.now() - MapaFeminicidioCache[cacheKey].timestamp < CACHE_TTL) {
            return res.json(MapaFeminicidioCache[cacheKey]);
        }

        const linhas = await Evolucao_mensal_cisp.findAll({
            attributes: [
                'cisp',
                'ano',
                [Sequelize.fn('SUM', Sequelize.col('feminicidio')), 'total'],
                [Sequelize.fn('AVG', Sequelize.col('pop_circ')), 'pop_circ'],
                [Sequelize.fn('SUM', Sequelize.col('taxa_feminicidio')), 'taxa']
            ],
            where,
            group: ['cisp', 'ano'],
            order: [['ano', 'ASC']],
            raw: true
        });

        const registros = linhas.map(r => {
            const total = Number(r.total) || 0;
            const pop = Number(r.pop_circ) || 0;
            const taxa = Number(r.taxa) || 0;
            return {
                cisp: r.cisp,
                ano: Number(r.ano),
                total,
                taxa: Number(taxa.toFixed(2)),
                pop_circ: pop > 0 ? Number(pop.toFixed(2)) : null
            };
        });

        const { anos, registros: filtrados } = filtrarAPartirDoPrimeiroRegistro(registros);
        MapaFeminicidioCache[cacheKey] = { timestamp: Date.now(), anos, registros: filtrados };
        return res.json(MapaFeminicidioCache[cacheKey]);
    } catch (error) {
        console.error('Erro ao buscar dados de feminicídio:', error);
        res.status(500).json({ error: 'Erro ao buscar dados de feminicídio' });
    }
});

// Apreensão de Armas por CISP e ano (valores absolutos)
// Exemplo: /api/apreensao_armas/total_armas?inicio=2015&fim=2025
api.get('/apreensao_armas/total_armas', async (req, res) => {
    const { cacheKey, where } = criarFiltroAno(req.query);
    try {
        if (MapaArmasCache[cacheKey] && Date.now() - MapaArmasCache[cacheKey].timestamp < CACHE_TTL) {
            return res.json(MapaArmasCache[cacheKey]);
        }

        const linhas = await Armas_apreendidas_cisp.findAll({
            attributes: [
                'cisp',
                'ano',
                [Sequelize.literal('SUM(CASE WHEN total_armas > 0 THEN total_armas ELSE armas_de_fogo END)'), 'total']
            ],
            where,
            group: ['cisp', 'ano'],
            order: [['ano', 'ASC']],
            raw: true
        });

        const registros = linhas.map(r => ({
            cisp: r.cisp,
            ano: Number(r.ano),
            total: Number(r.total) || 0,
            taxa: null,
            pop_circ: null
        }));

        const { anos, registros: filtrados } = filtrarAPartirDoPrimeiroRegistro(registros);
        MapaArmasCache[cacheKey] = { timestamp: Date.now(), anos, registros: filtrados };
        return res.json(MapaArmasCache[cacheKey]);
    } catch (error) {
        console.error('Erro ao buscar dados de apreensão de armas:', error);
        res.status(500).json({ error: 'Erro ao buscar dados de apreensão de armas' });
    }
});

// Apreensão de Drogas por CISP e ano (valores absolutos)
// Exemplo: /api/apreensao_drogas/total_drogas?inicio=2015&fim=2025
api.get('/apreensao_drogas/total_drogas', async (req, res) => {
    const { cacheKey, where } = criarFiltroAno(req.query);
    try {
        if (MapaDrogasCache[cacheKey] && Date.now() - MapaDrogasCache[cacheKey].timestamp < CACHE_TTL) {
            return res.json(MapaDrogasCache[cacheKey]);
        }

        const linhas = await Evolucao_mensal_cisp.findAll({
            attributes: [
                'cisp',
                'ano',
                [Sequelize.fn('SUM', Sequelize.col('apreensao_drogas')), 'total']
            ],
            where,
            group: ['cisp', 'ano'],
            order: [['ano', 'ASC']],
            raw: true
        });

        const registros = linhas.map(r => ({
            cisp: r.cisp,
            ano: Number(r.ano),
            total: Number(r.total) || 0,
            taxa: null,
            pop_circ: null
        }));

        const { anos, registros: filtrados } = filtrarAPartirDoPrimeiroRegistro(registros);
        MapaDrogasCache[cacheKey] = { timestamp: Date.now(), anos, registros: filtrados };
        return res.json(MapaDrogasCache[cacheKey]);
    } catch (error) {
        console.error('Erro ao buscar dados de apreensão de drogas:', error);
        res.status(500).json({ error: 'Erro ao buscar dados de apreensão de drogas' });
    }
});

// ==========================================
// RANKING DE MUNICÍPIOS
// ==========================================

// Ranking de Roubos por município
// Exemplo: /api/municipios/ranking_roubos?inicio=2018&fim=2024
api.get('/municipios/ranking_roubos', async (req, res) => {
    const { cacheKey, where } = criarFiltroAno(req.query);
    try {
        if (RankingRoubosCache[cacheKey] && Date.now() - RankingRoubosCache[cacheKey].timestamp < CACHE_TTL) {
            return res.json(RankingRoubosCache[cacheKey]);
        }

        const linhas = await Base_municipio_mensal.findAll({
            attributes: [
                'fmun',
                'ano',
                [Sequelize.fn('SUM', Sequelize.col('total_roubos')), 'total'],
                [Sequelize.fn('SUM', Sequelize.col('taxa_total_roubos')), 'taxa']
            ],
            where,
            group: ['fmun', 'ano'],
            order: [['ano', 'ASC']],
            raw: true
        });

        const registros = linhas.map(r => ({
            municipio: r.fmun,
            ano: Number(r.ano),
            total: Number(r.total) || 0,
            taxa: Number((Number(r.taxa) || 0).toFixed(2))
        }));

        const { anos, registros: filtrados } = filtrarAPartirDoPrimeiroRegistro(registros);
        RankingRoubosCache[cacheKey] = { timestamp: Date.now(), anos, registros: filtrados };
        return res.json(RankingRoubosCache[cacheKey]);
    } catch (error) {
        console.error('Erro ao buscar ranking de roubos:', error);
        res.status(500).json({ error: 'Erro ao buscar ranking de roubos' });
    }
});

// Ranking de Homicídios por município
// Exemplo: /api/municipios/ranking_homicidios?inicio=2018&fim=2024
api.get('/municipios/ranking_homicidios', async (req, res) => {
    const { cacheKey, where } = criarFiltroAno(req.query);
    try {
        if (RankingHomiCache[cacheKey] && Date.now() - RankingHomiCache[cacheKey].timestamp < CACHE_TTL) {
            return res.json(RankingHomiCache[cacheKey]);
        }

        const linhas = await Base_municipio_mensal.findAll({
            attributes: [
                'fmun',
                'ano',
                [Sequelize.literal('SUM(hom_doloso) + SUM(hom_por_interv_policial) + SUM(hom_culposo)'), 'total'],
                [Sequelize.fn('SUM', Sequelize.col('taxa_homicidios')), 'taxa']
            ],
            where,
            group: ['fmun', 'ano'],
            order: [['ano', 'ASC']],
            raw: true
        });

        const registros = linhas.map(r => ({
            municipio: r.fmun,
            ano: Number(r.ano),
            total: Number(r.total) || 0,
            taxa: Number((Number(r.taxa) || 0).toFixed(2))
        }));

        const { anos, registros: filtrados } = filtrarAPartirDoPrimeiroRegistro(registros);
        RankingHomiCache[cacheKey] = { timestamp: Date.now(), anos, registros: filtrados };
        return res.json(RankingHomiCache[cacheKey]);
    } catch (error) {
        console.error('Erro ao buscar ranking de homicídios:', error);
        res.status(500).json({ error: 'Erro ao buscar ranking de homicídios' });
    }
});

// Ranking de Furtos por município
// Exemplo: /api/municipios/ranking_furtos?inicio=2018&fim=2024
api.get('/municipios/ranking_furtos', async (req, res) => {
    const { cacheKey, where } = criarFiltroAno(req.query);
    try {
        if (RankingFurtosCache[cacheKey] && Date.now() - RankingFurtosCache[cacheKey].timestamp < CACHE_TTL) {
            return res.json(RankingFurtosCache[cacheKey]);
        }

        const linhas = await Base_municipio_mensal.findAll({
            attributes: [
                'fmun',
                'ano',
                [Sequelize.fn('SUM', Sequelize.col('total_furtos')), 'total'],
                [Sequelize.fn('SUM', Sequelize.col('taxa_total_furtos')), 'taxa']
            ],
            where,
            group: ['fmun', 'ano'],
            order: [['ano', 'ASC']],
            raw: true
        });

        const registros = linhas.map(r => ({
            municipio: r.fmun,
            ano: Number(r.ano),
            total: Number(r.total) || 0,
            taxa: Number((Number(r.taxa) || 0).toFixed(2))
        }));

        const { anos, registros: filtrados } = filtrarAPartirDoPrimeiroRegistro(registros);
        RankingFurtosCache[cacheKey] = { timestamp: Date.now(), anos, registros: filtrados };
        return res.json(RankingFurtosCache[cacheKey]);
    } catch (error) {
        console.error('Erro ao buscar ranking de furtos:', error);
        res.status(500).json({ error: 'Erro ao buscar ranking de furtos' });
    }
});

// Ranking de Feminicídio por município
// Exemplo: /api/municipios/ranking_feminicidio?inicio=2024&fim=2026
api.get('/municipios/ranking_feminicidio', async (req, res) => {
    const { cacheKey, where } = criarFiltroAno(req.query);
    try {
        if (RankingFeminicidioCache[cacheKey] && Date.now() - RankingFeminicidioCache[cacheKey].timestamp < CACHE_TTL) {
            return res.json(RankingFeminicidioCache[cacheKey]);
        }

        const linhas = await Base_municipio_mensal.findAll({
            attributes: [
                'fmun',
                'ano',
                [Sequelize.fn('SUM', Sequelize.col('feminicidio')), 'total'],
                [Sequelize.fn('SUM', Sequelize.col('taxa_feminicidio')), 'taxa']
            ],
            where,
            group: ['fmun', 'ano'],
            order: [['ano', 'ASC']],
            raw: true
        });

        const registros = linhas.map(r => ({
            municipio: r.fmun,
            ano: Number(r.ano),
            total: Number(r.total) || 0,
            taxa: Number((Number(r.taxa) || 0).toFixed(2))
        }));

        const { anos, registros: filtrados } = filtrarAPartirDoPrimeiroRegistro(registros);
        RankingFeminicidioCache[cacheKey] = { timestamp: Date.now(), anos, registros: filtrados };
        return res.json(RankingFeminicidioCache[cacheKey]);
    } catch (error) {
        console.error('Erro ao buscar ranking de feminicídio:', error);
        res.status(500).json({ error: 'Erro ao buscar ranking de feminicídio' });
    }
});

// Ranking de Apreensão de Drogas por município (valores absolutos)
// Exemplo: /api/municipios/ranking_drogas?inicio=2018&fim=2024
api.get('/municipios/ranking_drogas', async (req, res) => {
    const { cacheKey, where } = criarFiltroAno(req.query);
    try {
        if (RankingDrogasCache[cacheKey] && Date.now() - RankingDrogasCache[cacheKey].timestamp < CACHE_TTL) {
            return res.json(RankingDrogasCache[cacheKey]);
        }

        const linhas = await Base_municipio_mensal.findAll({
            attributes: [
                'fmun',
                'ano',
                [Sequelize.fn('SUM', Sequelize.col('apreensao_drogas')), 'total']
            ],
            where,
            group: ['fmun', 'ano'],
            order: [['ano', 'ASC']],
            raw: true
        });

        const registros = linhas.map(r => ({
            municipio: r.fmun,
            ano: Number(r.ano),
            total: Number(r.total) || 0,
            taxa: null
        }));

        const { anos, registros: filtrados } = filtrarAPartirDoPrimeiroRegistro(registros);
        RankingDrogasCache[cacheKey] = { timestamp: Date.now(), anos, registros: filtrados };
        return res.json(RankingDrogasCache[cacheKey]);
    } catch (error) {
        console.error('Erro ao buscar ranking de apreensão de drogas:', error);
        res.status(500).json({ error: 'Erro ao buscar ranking de apreensão de drogas' });
    }
});

module.exports = api;
