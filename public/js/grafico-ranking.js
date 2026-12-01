function criarGraficoRanking(config = {}) {
    const elCanvas = document.getElementById(config.canvasId || 'graficoRanking');
    if (!elCanvas) return null;

    const elContainer = document.getElementById(config.containerId || 'containerCanvasRanking');
    const elAviso = document.getElementById(config.avisoId || 'avisoRanking');
    const urlDados = config.urlDados || null;
    const ehAbsoluto = config.modoMetrica === 'absoluto';
    const ALTURA_POR_BARRA = 28;

    let grafico = null;
    let dadosCache = null;
    let periodoPendente = null;

    function ajustarAltura(qtdItens) {
        if (!elContainer) return;
        elContainer.style.height = qtdItens ? `${Math.max(180, qtdItens * ALTURA_POR_BARRA)}px` : '100%';
    }

    function renderizar({ labels = [], valores = [] } = {}) {
        if (!labels.length) {
            if (grafico) {
                grafico.destroy();
                grafico = null;
            }
            ajustarAltura(0);
            if (elAviso) {
                elAviso.textContent = 'Dados do ranking ainda não disponíveis.';
                elAviso.classList.remove('d-none');
            }
            return;
        }

        if (elAviso) elAviso.classList.add('d-none');
        ajustarAltura(labels.length);

        if (grafico) {
            grafico.data.labels = labels;
            grafico.data.datasets[0].data = valores;
            grafico.resize();
            grafico.update();
            return;
        }

        Chart.defaults.color = '#d4cfc5';
        Chart.defaults.borderColor = 'rgba(255, 255, 255, 0.1)';

        grafico = new Chart(elCanvas, {
            type: 'bar',
            data: {
                labels,
                datasets: [{
                    label: ehAbsoluto ? 'Total de ocorrências' : 'Taxa média anual (/100 mil hab.)',
                    data: valores,
                    backgroundColor: '#fed085',
                    barThickness: 16
                }]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { beginAtZero: true },
                    y: { ticks: { autoSkip: false } }
                }
            }
        });
    }

    function filtrarPeriodo(anoInicio, anoFim) {
        periodoPendente = { anoInicio, anoFim };
        if (!dadosCache) return;

        const porMunicipio = {};
        for (const reg of dadosCache.registros) {
            if (anoInicio !== undefined && anoFim !== undefined && (reg.ano < anoInicio || reg.ano > anoFim)) {
                continue;
            }
            const item = porMunicipio[reg.municipio] ||= { soma: 0, qtdAnos: 0 };
            item.soma += ehAbsoluto ? reg.total : reg.taxa;
            item.qtdAnos += 1;
        }

        const ordenado = Object.entries(porMunicipio)
            .map(([municipio, item]) => ({
                municipio,
                valor: ehAbsoluto ? item.soma : Number((item.soma / item.qtdAnos).toFixed(2))
            }))
            .sort((a, b) => b.valor - a.valor);

        renderizar({
            labels: ordenado.map(i => i.municipio),
            valores: ordenado.map(i => i.valor)
        });
    }

    async function carregar() {
        if (!urlDados) {
            renderizar();
            return;
        }

        try {
            const resposta = await fetch(urlDados);
            if (!resposta.ok) throw new Error('Falha ao carregar ranking');
            dadosCache = await resposta.json();

            if (periodoPendente) {
                filtrarPeriodo(periodoPendente.anoInicio, periodoPendente.anoFim);
            } else {
                filtrarPeriodo();
            }
        } catch (erro) {
            console.warn('API de ranking indisponível:', urlDados);
            renderizar();
        }
    }

    carregar();

    return { filtrarPeriodo };
}
