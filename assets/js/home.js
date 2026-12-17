(function () {
  HSGF.composition(document.getElementById('sunburst'), '');
  HSGF.mainResults(document.getElementById('main-chart'), document.getElementById('main-ctl'), document.getElementById('main-table'), '');
  HSGF.models(document.getElementById('models-chart'), document.getElementById('models-table'), '');

  document.getElementById('legend-slot').innerHTML = HSGQ.legend();
  let D;
  const show = () => {
    const pool = D.questions;
    const q = pool[Math.floor(Math.random() * pool.length)];
    document.getElementById('example').innerHTML = HSGQ.card(q, D, { link: true });
  };
  HSGQ.load('').then(d => { D = d; show(); });
  document.getElementById('another').addEventListener('click', () => D && show());
})();
