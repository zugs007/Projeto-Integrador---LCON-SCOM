let tempChartInstance = null;
const MAX_CHART_POINTS = 60;

function initTempChart() {
    const ctx = document.getElementById('tempChart').getContext('2d');

    tempChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [
                {
                    label: 'Temperatura (°C)',
                    data: [],
                    borderColor: '#0d6efd',
                    backgroundColor: 'rgba(13, 110, 253, 0.12)',
                    borderWidth: 2,
                    tension: 0.25,
                    fill: true,
                    pointRadius: 2
                },
                {
                    label: 'Setpoint (°C)',
                    data: [],
                    borderColor: '#dc3545',
                    borderWidth: 2,
                    borderDash: [6, 6],
                    pointRadius: 0,
                    fill: false
                }
            ]
        },
        options: {
            responsive: true,
            animation: false,
            interaction: {
                mode: 'index',
                intersect: false
            },
            scales: {
                x: {
                    ticks: { maxTicksLimit: 10 }
                },
                y: {
                    min: 20,
                    max: 100,
                    title: {
                        display: true,
                        text: 'Temperatura (°C)'
                    }
                }
            }
        }
    });
}

function setChartInitialData(labels, temperatures, setpoints) {
    if (!tempChartInstance) return;

    tempChartInstance.data.labels = labels.slice(-MAX_CHART_POINTS);
    tempChartInstance.data.datasets[0].data = temperatures.slice(-MAX_CHART_POINTS);
    tempChartInstance.data.datasets[1].data = setpoints.slice(-MAX_CHART_POINTS);
    tempChartInstance.update('none');
}

function addChartPoint(label, temperature, setpoint) {
    if (!tempChartInstance) return;

    const { labels, datasets } = tempChartInstance.data;

    labels.push(label);
    datasets[0].data.push(temperature);
    datasets[1].data.push(setpoint);

    if (labels.length > MAX_CHART_POINTS) {
        labels.shift();
        datasets[0].data.shift();
        datasets[1].data.shift();
    }

    tempChartInstance.update('none');
}