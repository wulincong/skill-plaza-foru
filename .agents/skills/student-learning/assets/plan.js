(() => {
  const days = Array.from(document.querySelectorAll('.day'))
  const toggle = document.querySelector('#toggle')
  const update = () => {
    toggle.textContent = days.every(day => day.open) ? '全部收起' : '全部展开'
  }
  toggle.hidden = false
  toggle.onclick = () => {
    const expand = days.some(day => !day.open)
    days.forEach(day => { day.open = expand })
  }
  days.forEach(day => day.addEventListener('toggle', update))
  update()
  function reveal() {
    const target = document.getElementById(location.hash.slice(1))
    const day = target?.matches('.day') ? target : target?.querySelector('.day')
    if (day) day.open = true
  }
  document.addEventListener('click', e => {
    const link = e.target.closest('a')
    if (link?.hash && link.hash === location.hash) reveal()
  })
  addEventListener('hashchange', reveal)
  reveal()

  let previouslyOpen = []
  addEventListener('beforeprint', () => {
    previouslyOpen = days.filter(day => day.open)
    days.forEach(day => { day.open = true })
  })
  addEventListener('afterprint', () => days.forEach(day => { day.open = previouslyOpen.includes(day) }))

  const h = React.createElement
  const { PieChart, Pie, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } = Recharts
  const root = node => ReactDOM.createRoot(node)
  const legend = Array.from(document.querySelectorAll('.key'), el => ({
    index: Number(el.dataset.index), name: el.dataset.kind, value: Number(el.dataset.minutes), fill: el.style.getPropertyValue('--tone')
  }))
  const hint = () => h(Tooltip, {
    formatter: value => value + ' 分钟', cursor: {fill:'var(--line)'},
    contentStyle: {background:'var(--card)', border:'1px solid var(--line)', borderRadius:12, fontSize:13},
    itemStyle: {color:'var(--ink)'}, isAnimationActive:false, allowEscapeViewBox:{x:false,y:true}
  })
  root(document.querySelector('#mix')).render(h(PieChart, {width:168, height:168},
    h(Pie, {data:legend, dataKey:'value', innerRadius:60, outerRadius:79, startAngle:90, endAngle:-270,
      paddingAngle:legend.length > 1 ? 3 : 0, cornerRadius:4, stroke:'none', isAnimationActive:false})))

  const plot = document.querySelector('#load')
  const chart = root(plot)
  const buttons = Array.from(document.querySelectorAll('[data-period]'))
  const render = period => {
    buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.period === period)))
    const rows = period === '周' ? document.querySelectorAll('.week') : days
    const data = Array.from(rows, (row, i) => {
      const totals = JSON.parse(row.dataset.totals)
      return {label: '第' + (i + 1) + period, ...Object.fromEntries(legend.map(k => [k.name, totals[k.index]]))}
    })
    plot.style.minWidth = Math.max(240, data.length * 44 + 44) + 'px'
    plot.parentElement.scrollLeft = 0
    const axis = {axisLine:false, tickLine:false, tick:{fill:'var(--muted)',fontSize:11}}
    chart.render(h(ResponsiveContainer,{width:'100%', height:200},
      h(BarChart,{data, margin:{top:10,right:6,bottom:0,left:0}, maxBarSize:54, barCategoryGap:'22%'},
        h(CartesianGrid,{vertical:false,stroke:'var(--line)'}),
        h(XAxis,{...axis, dataKey:'label', interval:0, tickMargin:10}),
        h(YAxis,{...axis, width:38, allowDecimals:false, domain:[0,'auto']}),
        hint(), ...legend.map(k=>h(Bar,{key:k.name,dataKey:k.name,stackId:'mins',fill:k.fill,isAnimationActive:false})))))
  }
  buttons.forEach(b => b.onclick = () => render(b.dataset.period))
  render(document.querySelectorAll('.week').length > 1 ? '周' : '天')
  document.querySelector('.switch').hidden = false
})()
