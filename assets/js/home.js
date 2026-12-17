(function () {
  HSGF.composition(document.getElementById('sunburst'), '');
  HSGF.models(document.getElementById('models-chart'), document.getElementById('models-table'), '');

  document.getElementById('legend-slot').innerHTML = HSGQ.legend();
  let D;
  const show = () => {
    const pool = D.questions;
    const q = pool[Math.floor(Math.random() * pool.length)];
    document.getElementById('example').innerHTML = HSGQ.card(q, D, { link: true });
  };
  HSGQ.load('', 'sample.json').then(d => { D = d; show(); });
  document.getElementById('another').addEventListener('click', () => D && show());
})();

(async function () {
  const { C, fmt } = HSGC;
  const R = await HSGF.getJSON('assets/data/results.json');
  const STY = { naive: { color: C.gray, shape: 'square', name: 'Naive' }, 'sparse links': { color: C.blue, shape: 'diamond', dash: true, name: 'Sparse links' }, 'quantization + thresholding': { color: C.mag, shape: 'circle', name: 'Sparse + compressed' } };
  const series = R.compression_duration.map(s => ({ ...STY[s.name], points: s.median, band: s.iqr }));
  HSGC.line(document.getElementById('dur'), { series, xLabel: 'Recording length (min)', yLabel: 'HSG size (MB)', xName: 'Length', xFormat: v => v + ' min', valueFormat: v => fmt(v) + ' MB', bandName: 'IQR', height: 260, xTicks: [1, 3, 5, 10, 15] });
  const lg = document.getElementById('dur-legend'); HSGC.legend(lg, series);
  HSGC.table(document.getElementById('dur-table'), ['Minutes', 'Naive (MB)', 'Sparse links', 'Sparse + compressed'], R.compression_duration[0].median.map((p, i) => [p[0], fmt(p[1]), fmt(R.compression_duration[1].median[i][1]), fmt(R.compression_duration[2].median[i][1])]));
})();
