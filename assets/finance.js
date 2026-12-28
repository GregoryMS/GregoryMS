(() => {
  'use strict';
  const {currencies,europeanMarkets,search,normalizeSymbol,cleanFavourites}=GregleFinance;
  const $=id=>document.getElementById(id);
  const storageKey='gregle-finance-favourites';
  let favourites=[{symbol:'NASDAQ:AAPL',name:'Apple'},{symbol:'NASDAQ:MSFT',name:'Microsoft'},{symbol:'FX_IDC:USDCAD',name:'USD/CAD'},{symbol:'FX_IDC:GBPCAD',name:'GBP/CAD'}];
  try { const saved=localStorage.getItem(storageKey); if(saved!==null) favourites=cleanFavourites(JSON.parse(saved)); } catch (_) {}
  const params=new URLSearchParams(location.search);
  let symbol=normalizeSymbol(params.get('tvwidgetsymbol') || params.get('symbol')) || 'NASDAQ:AAPL';
  let activeView='markets';
  let editingFavourites=false;
  const views=['markets','explore','currencies'];
  const tabs=Array.from(document.querySelectorAll('[data-finance-view]'));
  const loadedViews=new Set();
  const disposers=new Map();
  const chartURL=()=>`https://www.tradingview.com/chart/?symbol=${encodeURIComponent(symbol)}`;
  const localChartURL=new URL(location.href).origin + new URL(location.href).pathname;
  const theme=()=>document.documentElement.classList.contains('dark-mode') ? 'dark' : 'light';

  // Use the exchange cities' time zones, including their independent daylight saving transitions.
  const clocks = [
    ['toronto','America/Toronto'], ['london','Europe/London'],
    ['tokyo','Asia/Tokyo'], ['sydney','Australia/Sydney'],
    ['londonEU','Europe/London'], ['oslo','Europe/Oslo'],
    ['frankfurt','Europe/Berlin'], ['helsinki','Europe/Helsinki']
  ].map(([id,timeZone]) => {
    const time = new Intl.DateTimeFormat('en-GB',{timeZone,hour:'2-digit',minute:'2-digit'});
    const day = new Intl.DateTimeFormat('en-GB',{timeZone,weekday:'short',day:'numeric',month:'short'});
    const date = document.createElement('small');
    const value = document.createElement('strong');
    $(id).append(value,date);
    return now => {
      const stamp = time.format(now);
      const today = day.format(now);
      if (value.textContent !== stamp || date.textContent !== today) {
        value.textContent = stamp;
        date.textContent = today;
        date.dataset.weekday = date.textContent.slice(0,3);
      }
    };
  });
  function updateClocks() {
    if (document.hidden || $('clocks').hidden) return;
    const now = new Date();
    clocks.forEach(update => update(now));
  }
  window.setInterval?.(updateClocks,10000);
  document.addEventListener('visibilitychange',updateClocks);

  function embed(id,kind,config,label,fallback) {
    disposers.get(id)?.();
    const host=$(id);
    host.replaceChildren();
    const container=document.createElement('div');
    container.className='tradingview-widget-container';
    const slot=document.createElement('div');
    slot.className='tradingview-widget-container__widget';
    slot.textContent=`Loading ${label.toLowerCase()}…`;
    const attribution=document.createElement('div');
    attribution.className='tradingview-widget-copyright';
    const link=document.createElement('a');
    link.href=fallback; link.target='_blank'; link.rel='noopener nofollow';
    link.textContent=`${label} by TradingView`;
    attribution.append(link);
    const script=document.createElement('script');
    script.src=`https://s3.tradingview.com/external-embedding/embed-widget-${kind}.js`;
    script.async=true;
    script.textContent=JSON.stringify(config);
    let disposed=false;
    const observer=new MutationObserver(()=>{
      const frame=container.querySelector('iframe');
      if(frame) {
        frame.title=label; clearTimeout(timer); observer.disconnect();
      }
    });
    const cleanup=()=>{ disposed=true; clearTimeout(timer); observer.disconnect(); script.onerror=null; };
    const fail=()=>{
      if(disposed) return;
      cleanup();
      const message=document.createElement('div'); message.className='widget-error';
      const text=document.createElement('p'); text.textContent=`${label} could not load. Check your connection or open TradingView.`;
      const retry=document.createElement('button'); retry.className='pill'; retry.type='button'; retry.textContent='Try again';
      retry.addEventListener('click',()=>embed(id,kind,config,label,fallback));
      message.append(text,retry,link);
      host.replaceChildren(message);
    };
    const timer=setTimeout(fail,20000);
    script.onerror=fail;
    observer.observe(container,{childList:true,subtree:true});
    disposers.set(id,cleanup);
    container.append(slot,attribution); host.append(container); container.append(script);
  }
  function renderAdvanced() {
    $('chartFallback').href=chartURL();
    embed('chartWidget','advanced-chart',{
      autosize:true,symbol,interval:'D',timezone:'Etc/UTC',theme:theme(),style:'3',locale:'en',
      allow_symbol_change:true,hide_top_toolbar:false,hide_side_toolbar:true,hide_volume:false,
      withdateranges:true,save_image:false,calendar:false,details:false,hotlist:false,
      backgroundColor:theme()==='dark' ? '#2c2c2c' : '#ffffff',support_host:'https://www.tradingview.com'
    },'Interactive stock and currency chart',chartURL());
  }
  const rates=GregleRates;
  const data=Object.fromEntries(Object.entries(rates.feeds).map(([id,feed])=>
    [id,{...feed.cache(),loading:false,failed:false}]));
  const providers={BOC:'Bank of Canada',ECB:'European Central Bank'};
  let advanced=false,period=3;
  let euroGroup=Object.keys(europeanMarkets).find(key=>key.toLowerCase()===params.get('europe'))||'Benchmarks';
  let marketGroup=params.has('europe')?'Europe':'Indices';
  const regionalRates=()=>marketGroup!=='Europe'?'CAD':euroGroup==='Nordics'?'Nordics':'Europe';
  let rateGroup=regionalRates();
  const europeNotes={
    Benchmarks:'CFDs track an index and can differ from its published value.',
    UK:'UK shares on Turquoise · Prices in pence (GBX)',
    Eurozone:'Euro prices from Xetra, Turquoise and Madrid.',
    Nordics:'Norwegian shares use their Stockholm listings.'
  };
  const markets={
    Indices:['TSX:TSX','FOREXCOM:SPXUSD','FOREXCOM:NSXUSD','FOREXCOM:DJI','FOREXCOM:UKXGBP','TSX:XIU'],
    Stocks:['NASDAQ:AAPL','NASDAQ:MSFT','NASDAQ:NVDA','NASDAQ:GOOGL','NASDAQ:AMZN','NASDAQ:TSLA'],
    Canada:['TSX:RY','TSX:TD','TSX:SHOP','TSX:ENB','TSX:CNR','TSX:BMO']
  };
  const groups={
    CAD:['USDCAD','GBPCAD','EURCAD','NOKCAD','SEKCAD','AUDCAD','NZDCAD','CHFCAD','JPYCAD','CADJPY'],
    Major:['USDCAD','EURUSD','GBPUSD','USDJPY','AUDUSD','USDCHF'],
    Europe:['EURGBP','EURCHF','EURNOK','EURSEK','EURDKK','EURISK','EURPLN','EURCZK','EURHUF','EURRON','GBPCHF','GBPNOK','GBPSEK'],
    Nordics:['EURNOK','EURSEK','EURDKK','EURISK','NOKSEK','NOKDKK','SEKDKK','NOKISK','GBPNOK','GBPSEK']
  };
  const formatDate=date=>new Date(date+'T00:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
  const price=value=>value.toFixed(value<0.1?6:4);
  const sourceFor=code=>rates.source(code.slice(0,3),code.slice(3));
  const historyFor=code=>rates.history(data[sourceFor(code)].rows,code.slice(0,3),code.slice(3));
  const itemFor=code=>search(code).find(item=>item.symbol===code) || {symbol:code,name:code};
  const currentItem=()=>favourites.find(f=>f.symbol===symbol)||itemFor(symbol);
  function element(tag,css,value) {
    const node=document.createElement(tag);
    if(css) node.className=css;
    if(value!==undefined) node.textContent=value;
    return node;
  }
  function filters(id,options,select) {
    for(const option of options) {
      const button=element('button','',option);
      button.type='button';
      button.addEventListener('click',()=>select(option));
      $(id).append(button);
    }
  }
  function activeFilter(id,label) {
    for(const button of $(id).children) button.setAttribute('aria-pressed',String(button.textContent===label));
  }
  function change(node,start,end) {
    const diff=100*(end/start-1);
    node.className='change '+(diff>0?'positive':diff<0?'negative':'');
    node.textContent=diff.toLocaleString('en-GB',{maximumFractionDigits:2,minimumFractionDigits:2,signDisplay:'exceptZero'})+'%';
  }
  function rateStatus(id) {
    const table=data[id], {loading,failed}=table;
    if(!table.rows.length) return failed?'Rates unavailable. Reconnect and refresh to try again.':'Loading daily rates…';
    const date=table.rows.at(-1).date;
    const saved=failed || window.navigator?.onLine===false || Date.now()-table.time>86400000;
    return (saved?'Saved rates · ':'')+providers[id]+' · '+formatDate(date)+(loading?' · Updating…':failed?' · Update failed':'');
  }
  function svgNode(tag,attrs) {
    const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [name,value] of Object.entries(attrs)) node.setAttribute(name,value);
    return node;
  }
  function plot(points,large=false) {
    const w=large?640:110,h=large?220:40,pad=large?10:3;
    const svg=svgNode('svg',{viewBox:'0 0 '+w+' '+h,preserveAspectRatio:'none','aria-hidden':'true'});
    const values=points.map(p=>p.value);
    const min=Math.min(...values),max=Math.max(...values);
    const coords=values.map((value,i)=>[
      pad+(w-2*pad)*(values.length===1 ? .5:i/(values.length-1)),
      pad+(h-2*pad)*(max===min ? .5:(max-value)/(max-min))
    ]);
    const d='M'+coords.map(([x,y])=>x.toFixed(2)+' '+y.toFixed(2)).join('L');
    if(large) {
      const defs=svgNode('defs',{}), gradient=svgNode('linearGradient',{id:'wash',x2:'0%',y2:'100%'});
      gradient.append(svgNode('stop',{offset:0,'stop-color':'currentColor','stop-opacity':.24}),
        svgNode('stop',{offset:1,'stop-color':'currentColor','stop-opacity':0}));
      defs.append(gradient);
      svg.append(defs,svgNode('path',{d:d+'V'+h+'H'+pad+'Z',fill:'url(#wash)'}));
    }
    svg.append(svgNode('path',{d,fill:'none',stroke:'currentColor','stroke-width':large?2.5:1.8,
      'stroke-linejoin':'round','stroke-linecap':'round','vector-effect':'non-scaling-stroke'}));
    if(large) {
      const cursor=svgNode('line',{y1:0,y2:h,stroke:'currentColor','stroke-dasharray':'4 4',opacity:.55});
      const dot=svgNode('circle',{r:5,fill:'currentColor',stroke:'var(--panel)','stroke-width':2});
      svg.append(cursor,dot);
      const slider=$('ratePlot');
      slider.tabIndex=0;
      slider.setAttribute('role','slider');
      slider.setAttribute('aria-label','Daily rate by publication date');
      slider.setAttribute('aria-valuemin','0');
      slider.setAttribute('aria-valuemax',points.length-1);
      let index=points.length-1;
      function highlight(i) {
        index=Math.min(points.length-1,Math.max(0,i));
        const [x,y]=coords[index],p=points[index];
        cursor.setAttribute('x1',x); cursor.setAttribute('x2',x);
        dot.setAttribute('cx',x); dot.setAttribute('cy',y);
        $('rateValue').textContent=price(p.value);
        change($('rateDelta'),values[0],p.value);
        $('rateDelta').textContent+=' · '+formatDate(p.date);
        slider.setAttribute('aria-valuenow',index);
        slider.setAttribute('aria-valuetext',formatDate(p.date)+' · '+price(p.value));
      }
      slider.onpointermove=slider.onpointerdown=e=>{
        const rect=slider.getBoundingClientRect();
        highlight(Math.round(((e.clientX-rect.left)*w/rect.width-pad)/(w-2*pad)*(points.length-1)));
      };
      slider.onpointerleave=e=>{ if(e.pointerType==='mouse') highlight(points.length-1); };
      slider.onkeydown=e=>{
        const next={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:points.length-1}[e.key];
        if(next!==undefined) { e.preventDefault(); highlight(next); }
      };
      highlight(index);
      $('axisLabels').replaceChildren(element('span','',formatDate(points[0].date)),element('span','',formatDate(points.at(-1).date)));
    }
    return svg;
  }
  function addQuote(node,points,id) {
    if(!points.length) return;
    const end=points.at(-1),copy=element('span','rate-numbers');
    copy.append(element('strong','',price(end.value)));
    if(points.length>1) {
      const delta=element('span');
      change(delta,points.at(-2).value,end.value);
      copy.append(delta);
      const month=rates.lastMonths(points,1);
      const graph=element('span','spark '+(end.value>=points.at(-2).value?'positive':'negative'));
      graph.append(plot(month));
      node.append(graph);
    }
    node.append(copy);
    node.title=formatDate(end.date)+' · '+providers[id]+' daily rate';
  }
  function rateRow(code,compact=false) {
    const item=itemFor('FX_IDC:'+code);
    const row=element('button',compact?'summary-rate panel':'rate-row');
    row.type='button';
    if(compact) row.append(element('span','rate-name',item.name));
    else row.append(...symbolLabel(item));
    const points=historyFor(code);
    const id=sourceFor(code),table=data[id];
    addQuote(row,points,id);
    if(!points.length) row.append(element('span','no-rate',table.loading?'…':'—'));
    else if(points.at(-1).date!==table.rows.at(-1).date) row.append(element('small','older',formatDate(points.at(-1).date)));
    row.addEventListener('click',()=>choose(item));
    return row;
  }
  function convert() {
    const base=$('baseCurrency').value, quote=$('quoteCurrency').value;
    const raw=$('amount').value.trim().replace(',','.');
    const valid=/^(?:\d+\.?\d*|\.\d+)$/.test(raw) && raw.length<=18;
    $('amount').setAttribute('aria-invalid',String(!valid && !!raw));
    const point=historyFor(base+quote).at(-1);
    const value=base===quote?1:point?.value;
    $('converted').textContent=valid && value ? (Number(raw)*value).toLocaleString('en-CA',{
      minimumFractionDigits:2,maximumFractionDigits:Number(raw)*value<1?6:2
    }) : '—';
    $('unitRate').textContent=!valid && raw?'Enter a positive amount or zero.':base===quote?'Choose two different currencies.':
      point?'1 '+base+' = '+price(value)+' '+quote+' · '+formatDate(point.date)+' · '+providers[rates.source(base,quote)]:rateStatus(rates.source(base,quote));
  }
  function renderRates() {
    activeFilter('rateFilters',rateGroup);
    $('ratesStatus').textContent=rateStatus(sourceFor(groups[rateGroup][0]));
    $('refreshRates').disabled=Object.values(data).some(table=>table.loading);
    $('ratesList').replaceChildren(...groups[rateGroup].map(code=>rateRow(code)));
    convert();
  }
  function dailyChart() {
    const code=rates.pair(symbol).join(''),id=sourceFor(code);
    const points=rates.lastMonths(historyFor(code),period);
    activeFilter('periods',period+'M');
    $('ratePlot').hidden=$('axisLabels').hidden=points.length<2;
    $('rateSource').textContent=rateStatus(id)+(points.length>=2?' · Change since start of period':' · Insufficient history');
    if(points.length<2) {
      $('rateValue').textContent=points.length?price(points[0].value):'—';
      $('rateDelta').textContent=data[id].loading?'':'Use Advanced for market quotes.';
      return;
    }
    $('ratePlot').replaceChildren(plot(points,true));
  }
  function renderSummary() {
    const region=regionalRates();
    $('summaryTitle').textContent={CAD:'Canadian dollar',Europe:'European rates',Nordics:'Nordic rates'}[region];
    const codes=region==='CAD'?groups.CAD.slice(0,3):region==='Nordics'?groups.Nordics.slice(0,3):['EURGBP','EURNOK','EURSEK'];
    $('summaryDate').textContent=rateStatus(sourceFor(codes[0]));
    $('cadSummary').replaceChildren(...codes.map(c=>rateRow(c,true)));
  }
  function refreshDisplay() {
    renderSummary();
    renderRates();
    renderFavourites();
    if(marketGroup==='Saved') renderBoard();
    if(loadedViews.has('explore') && rates.pair(symbol) && !advanced) dailyChart();
  }
  function updateRates(force=false) {
    return Promise.all(Object.entries(rates.feeds).map(async ([id,feed])=>{
      const table=data[id];
      if(table.loading || (!force && Date.now()-table.time<4*3600000)) return;
      if(window.navigator?.onLine===false) { table.failed=true; refreshDisplay(); return; }
      table.loading=true;
      table.failed=false;
      $('refreshRates').disabled=true;
      $('ratesStatus').textContent=rateStatus(sourceFor(groups[rateGroup][0]));
      try { Object.assign(table,await feed.refresh(table)); }
      catch { table.failed=true; }
      finally { table.loading=false; refreshDisplay(); }
    }));
  }

  // One shared Web Component module handles exchange quotes. No iframe or
  // extraction of provider data. Gregle owns the categories and navigation.
  let moduleState='idle';
  function loadQuotes() {
    if(moduleState!=='idle' || window.navigator?.onLine===false) return;
    moduleState='loading';
    const script=document.createElement('script');
    script.type='module';
    script.src='https://widgets.tradingview-widget.com/w/en/tv-mini-chart.js';
    const fail=()=>{
      if(moduleState!=='loading') return;
      clearTimeout(timeout);
      moduleState='failed';
      renderBoard();
    };
    const timeout=setTimeout(fail,18000);
    script.onerror=fail;
    window.customElements?.whenDefined('tv-mini-chart').then(()=>{
      if(moduleState!=='loading') return;
      clearTimeout(timeout);
      moduleState='ready';
      $('marketStatus').textContent='';
    });
    $('quoteModule').replaceChildren(script);
  }
  function renderBoard() {
    disposers.get('backupQuotes')?.();
    $('backupQuotes').replaceChildren();
    $('backupQuotes').hidden=true;
    activeFilter('marketFilters',marketGroup);
    const european=marketGroup==='Europe';
    $('worldClocks').hidden=european;
    $('europeClocks').hidden=$('europeFilters').hidden=$('europeNote').hidden=!european;
    $('europeNote').textContent=europeNotes[euroGroup];
    activeFilter('europeFilters',euroGroup);
    const items=marketGroup==='Saved'?favourites:(european?europeanMarkets[euroGroup]:markets[marketGroup]).map(itemFor);
    const offline=window.navigator?.onLine===false;
    const unavailable=offline||moduleState==='failed';
    $('marketStatus').textContent='';
    if(!items.length) $('marketStatus').textContent='Star a search result to see it here.';
    else if(items.some(item=>!rates.pair(item.symbol))) {
      if(!unavailable) loadQuotes();
      else {
        $('marketStatus').textContent=offline?'Stock quotes require a connection.':'Stock quotes could not load. ';
        if(!offline) {
          const retry=element('button','text-link','Try again');
          retry.addEventListener('click',()=>{ moduleState='idle'; renderBoard(); });
          $('marketStatus').append(retry);
          // Keep the previously supported watchlist available if modules cannot load.
          $('backupQuotes').hidden=false;
          embed('backupQuotes','market-overview',{
            width:'100%',height:'100%',colorTheme:theme(),locale:'en',isTransparent:true,
            showChart:false,showSymbolLogo:true,largeChartUrl:localChartURL,
            tabs:[{title:marketGroup,symbols:items.filter(item=>!rates.pair(item.symbol))
              .map(item=>({s:item.symbol,d:item.name}))}]
          },'Market quotes','https://www.tradingview.com/markets/');
        }
      }
    }
    const cards=items.map(item=>{
      const fx=rates.pair(item.symbol);
      if(fx) return rateRow(fx.join(''),true);
      const card=element('article','security panel');
      const open=element('button','security-name',item.name);
      open.title='Explore '+item.symbol;
      open.addEventListener('click',()=>choose(item));
      const saveButton=element('button','round chart-star');
      saveButton.dataset.symbol=item.symbol;
      setStar(saveButton,item);
      saveButton.addEventListener('click',()=>{ toggleSaved(item); setStar(saveButton,item); });
      const head=element('div','security-head');
      head.append(open);
      if(item.symbol.startsWith('XETR:')) head.append(element('small','','6M · Daily'));
      head.append(saveButton);
      card.append(head);
      if(!unavailable) {
        const component=element('tv-mini-chart','',item.symbol+' · Loading…');
        component.setAttribute('symbol',item.symbol);
        // Public Xetra quotes are end-of-day only. Avoid intraday intervals.
        if(item.symbol.startsWith('XETR:')) component.setAttribute('time-frame','6M');
        component.setAttribute('symbol-url',localChartURL+'?symbol={tvprosymbol}#explore');
        component.addEventListener('tv-link-open',event=>{
          if(event.detail?.context?.symbol) { event.preventDefault(); choose(item); }
        });
        card.append(component);
      } else card.append(element('small','',item.symbol));
      return card;
    });
    $('marketWidget').replaceChildren(...cards);
  }
  function setStar(button,item) {
    const saved=favourites.some(f=>f.symbol===item.symbol);
    button.setAttribute('aria-pressed',String(saved));
    button.setAttribute('aria-label',(saved?'Remove ':'Save ')+item.name+(saved?' from favourites':' to favourites'));
    button.title=saved?'Remove from favourites':'Save to favourites';
    button.textContent=saved?'★':'☆';
  }
  function toggleSaved(item) {
    if(favourites.some(f=>f.symbol===item.symbol)) {
      favourites=favourites.filter(f=>f.symbol!==item.symbol);
      save();
    } else addFavourite(item);
  }
  function renderChart() {
    const fx=rates.pair(symbol);
    const native=fx && !advanced;
    $('exploreTitle').textContent=currentItem().name;
    $('chartFallback').href=chartURL();
    $('chartModes').hidden=!fx;
    $('dailyMode').setAttribute('aria-pressed',String(!advanced));
    $('advancedMode').setAttribute('aria-pressed',String(advanced));
    $('dailyChart').hidden=!native;
    $('chartWidget').hidden=$('chartHelp').hidden=Boolean(native);
    setStar($('starChart'),currentItem());
    if(native) {
      disposers.get('chartWidget')?.();
      $('chartWidget').replaceChildren();
      dailyChart();
    } else renderAdvanced();
  }
  function renderActiveView() {
    if(loadedViews.has(activeView)) return;
    if(activeView==='explore') renderChart();
    if(activeView==='markets') renderBoard();
    if(activeView==='currencies') renderRates();
    loadedViews.add(activeView);
  }
  function dismissResults() {
    $('searchResults').hidden=true;
    $('saveStatus').textContent='';
  }
  function showView(view,updateURL=true) {
    if(!views.includes(view)) return;
    activeView=view;
    $('favouriteNotice').textContent='';
    $('clocks').hidden=view!=='markets';
    updateClocks();
    tabs.forEach(tab=>{
      const selected=tab.dataset.financeView===view;
      tab.setAttribute('aria-selected',String(selected));
      tab.tabIndex=selected ? 0 : -1;
    });
    views.forEach(id=>{ $(id).hidden=id!==view; });
    dismissResults();
    if(updateURL) { const url=new URL(location.href); url.hash=view; history.replaceState(null,'',url); }
    renderActiveView();
    renderFavourites();
  }
  function choose(item,scroll=true) {
    symbol=item.symbol;
    advanced=false;
    const url=new URL(location.href); url.searchParams.delete('tvwidgetsymbol'); url.searchParams.set('symbol',symbol); url.hash='explore';
    history.replaceState(null,'',url);
    dismissResults(); $('symbolSearch').value=''; $('clearSearch').hidden=true;
    $('searchStatus').textContent=`Opening ${item.name} in the chart.`;
    loadedViews.delete('explore');
    showView('explore',false);
    if(scroll) { $('exploreTitle').focus({preventScroll:true}); $('financeViews').scrollIntoView({block:'start'}); }
  }
  function addFavourite(item) {
    if(favourites.some(f=>f.symbol===item.symbol)) return;
    if(favourites.length>=12) { $('favouriteNotice').textContent=$('saveStatus').textContent='You have 12 favourites. Use Edit to remove one first.'; return; }
    favourites.push({symbol:item.symbol,name:item.name}); save();
  }
  function save() {
    try { localStorage.setItem(storageKey,JSON.stringify(favourites)); $('saveStatus').textContent=''; }
    catch (_) { $('saveStatus').textContent='Favourites work for this visit, but this browser cannot save them.'; }
    renderFavourites();
    setStar($('starChart'),currentItem());
    if(activeView==='markets' && marketGroup!=='Saved') {
      for (const card of $('marketWidget').children) {
        const button=card.querySelector('.chart-star');
        setStar(button,itemFor(button.dataset.symbol));
      }
    } else if(activeView==='markets') renderBoard();
    else loadedViews.delete('markets');
  }
  function symbolLabel(item) {
    const [market,ticker]=item.symbol.split(':');
    const pair=market==='FX_IDC' && ticker?.length===6;
    const badge=document.createElement('span');
    badge.className='badge';
    badge.dataset.market=market;
    badge.setAttribute('aria-hidden','true');
    badge.textContent=pair ? ticker.slice(0,3) : item.name.slice(0,1).toUpperCase();
    if(item.symbol==='NASDAQ:MSFT') { badge.className+=' msft'; badge.textContent=''; }
    if(item.symbol==='NASDAQ:AAPL') badge.className+=' apple';
    if(pair) badge.dataset.base=ticker.slice(0,3);
    const label=document.createElement('span');
    label.className='symbol-label';
    const name=document.createElement('strong');
    name.textContent=item.name;
    const info=document.createElement('small');
    info.textContent=pair ? (search(item.symbol)[0]?.description || 'Currency pair') :
      ticker ? ticker+' · '+market : item.symbol;
    label.append(name,info);
    return [badge,label];
  }
  function renderFavourites() {
    $('favourites').replaceChildren();
    const sources=new Set(favourites.map(f=>rates.pair(f.symbol)).filter(Boolean).map(pair=>rates.source(...pair)));
    $('favouriteDate').textContent=[...sources].filter(id=>data[id].rows.length).map(rateStatus).join(' · ');
    $('favouriteNotice').textContent=$('saveStatus').textContent;
    if(!favourites.length) { const empty=document.createElement('span'); empty.className='hint'; empty.textContent='Search above and save a symbol to keep it here.'; $('favourites').append(empty); }
    favourites.forEach((item,index)=>{
      const chip=document.createElement('span'); chip.className='favourite';
      const open=document.createElement('button'); open.type='button'; open.append(...symbolLabel(item)); open.title=item.symbol;
      const fx=rates.pair(item.symbol);
      if(fx) addQuote(open,historyFor(fx.join('')),rates.source(...fx));
      if(activeView==='explore' && item.symbol===symbol) open.setAttribute('aria-current','true');
      open.addEventListener('click',()=>choose(item));
      const remove=document.createElement('button'); remove.type='button'; remove.className='remove-favourite'; remove.textContent='×'; remove.setAttribute('aria-label',`Remove ${item.name} from favourites`);
      remove.addEventListener('click',()=>{
        favourites=favourites.filter(f=>f.symbol!==item.symbol); save(); dismissResults();
        const next=$('favourites').children[Math.min(index,favourites.length-1)];
        (next?.querySelector('.remove-favourite') || $('editFavourites')).focus();
      });
      chip.append(open,remove); $('favourites').append(chip);
    });
  }
  function renderResults(suggest=false) {
    const query=$('symbolSearch').value.trim();
    $('clearSearch').hidden=!$('symbolSearch').value;
    const result=query ? search(query) : ['TSX:TSX','TSX:RY','NASDAQ:NVDA','FOREXCOM:SPXUSD','EUR/CAD','NOK/CAD'].map(code=>search(code)[0]);
    $('searchResults').replaceChildren(); $('searchResults').hidden=!query && !suggest;
    if(!query && !suggest) { $('searchStatus').textContent=''; return; }
    $('searchStatus').textContent=result.length ? `${result.length} suggestions. Select one to view its chart.` : 'No quick-search match. Use the chart’s symbol search for all listings.';
    if(!result.length) { const empty=document.createElement('p'); empty.className='lookup-empty'; empty.textContent='No quick-search match. Try an exchange:ticker, or click the symbol at the top left of the chart to search all listings.'; $('searchResults').append(empty); }
    result.forEach((item,index)=>{
      const row=document.createElement('div'); row.className='lookup-result';
      const open=document.createElement('button'); open.type='button'; open.className='choose-symbol';
      open.append(...symbolLabel(item)); open.addEventListener('click',()=>choose(item));
      const add=document.createElement('button'); add.className='round save-symbol'; add.type='button';
      const saved=favourites.some(f=>f.symbol===item.symbol); add.textContent=saved ? '★' : '☆'; add.title=saved ? 'Saved' : 'Add to favourites'; add.disabled=saved;
      add.setAttribute('aria-label',saved ? `${item.name} is saved` : `Save ${item.name} to favourites`);
      add.addEventListener('click',()=>{
        addFavourite(item); renderResults(true);
        $('searchResults').children[index]?.querySelector('.choose-symbol')?.focus();
      });
      row.append(open,add); $('searchResults').append(row);
    });
  }
  const input=$('symbolSearch');
  function startSearch() {
    input.focus();
    input.select();
    input.scrollIntoView({block:"nearest"});
    renderResults(true);
  }
  $('addFavourite').addEventListener('click',startSearch);
  $('clearSearch').addEventListener('click',()=>{ input.value=''; startSearch(); });
  input.addEventListener('input',()=>{ $('saveStatus').textContent=''; renderResults(); });
  input.addEventListener('focus',()=>renderResults(true));
  input.addEventListener('click',()=>{ if($('searchResults').hidden) renderResults(true); });
  input.addEventListener('keydown',event=>{
    if(event.key==='Escape') { event.preventDefault(); dismissResults(); }
    if(event.key==='ArrowDown') {
      event.preventDefault();
      if($('searchResults').hidden) renderResults(true);
      $('searchResults').querySelector('.choose-symbol')?.focus();
    }
  });
  $('searchResults').addEventListener('keydown',event=>{
    if(event.key==='Escape') { input.focus(); dismissResults(); return; }
    if(!['ArrowDown','ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    const row=event.target.closest('.lookup-result');
    const next=event.key==='ArrowDown' ? row.nextElementSibling : row.previousElementSibling;
    (next?.querySelector('.choose-symbol') || input).focus();
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='/' && !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.altKey &&
      event.target!==input && !$('financeCalculator').contains(event.target)) {
      event.preventDefault();
      startSearch();
    }
  });
  for(const type of ['click','focusin']) document.addEventListener(type,event=>{
    if(!event.composedPath?.().includes($('addFavourite')) && !event.composedPath?.().includes($('searchResults')) &&
       !document.querySelector('.lookup-panel').contains(event.target)) dismissResults();
  });
  $('symbolForm').addEventListener('submit',event=>{
    event.preventDefault(); const result=search($('symbolSearch').value);
    if(result.length) choose(result[0]); else renderResults();
  });
  for(const id of ['baseCurrency','quoteCurrency']) currencies.forEach(([code,name])=>{
    const option=document.createElement('option'); option.value=code; option.textContent=`${code} · ${name}`; $(id).append(option);
  });
  $('baseCurrency').value='USD'; $('quoteCurrency').value='CAD';
  const validatePair=()=>{ convert(); $('viewPair').disabled=$('baseCurrency').value===$('quoteCurrency').value; $('viewPair').textContent=$('viewPair').disabled ? 'Choose different currencies' : 'View chart'; };
  $('baseCurrency').addEventListener('change',validatePair); $('quoteCurrency').addEventListener('change',validatePair);
  $('swapPair').addEventListener('click',()=>{
    const base=$('baseCurrency'), quote=$('quoteCurrency');
    [base.value,quote.value]=[quote.value,base.value];
    validatePair();
  });
  $('pairForm').addEventListener('submit',event=>{
    event.preventDefault();
    const base=$('baseCurrency').value,quote=$('quoteCurrency').value;
    if(base===quote) return;
    choose({symbol:`FX_IDC:${base}${quote}`,name:`${base}/${quote}`});
  });
  $('editFavourites').addEventListener('click',()=>{
    editingFavourites=!editingFavourites;
    $('favouritesRow').classList.toggle('is-editing',editingFavourites);
    $('editFavourites').setAttribute('aria-pressed',String(editingFavourites));
    $('editFavourites').textContent=editingFavourites ? 'Done' : 'Edit';
    $('editFavourites').setAttribute('aria-label',editingFavourites ? 'Finish editing favourites' : 'Edit favourites');
  });
  function selectMarket(name,region=euroGroup) {
    marketGroup=name;
    euroGroup=region;
    const url=new URL(location.href);
    if(name==='Europe') url.searchParams.set('europe',region.toLowerCase());
    else url.searchParams.delete('europe');
    history.replaceState(null,'',url);
    rateGroup=regionalRates();
    renderBoard();
    renderSummary();
    renderRates();
  }
  filters('marketFilters',[...Object.keys(markets),'Europe','Saved'],name=>selectMarket(name));
  filters('europeFilters',Object.keys(europeanMarkets),name=>selectMarket('Europe',name));
  filters('rateFilters',Object.keys(groups),name=>{ rateGroup=name; renderRates(); });
  filters('periods',['1M','3M','6M','12M'],name=>{ period=parseInt(name,10); dailyChart(); });
  $('amount').addEventListener('input',convert);
  $('allRates').addEventListener('click',()=>{ rateGroup=regionalRates(); renderRates(); showView('currencies'); $('financeViews').scrollIntoView(); });
  $('starChart').addEventListener('click',()=>toggleSaved(currentItem()));
  $('advancedMode').addEventListener('click',()=>{ advanced=true; renderChart(); });
  $('dailyMode').addEventListener('click',()=>{ advanced=false; renderChart(); });
  $('refreshRates').addEventListener('click',()=>updateRates(true));
  $('reloadChart').addEventListener('click',()=>rates.pair(symbol)&&!advanced?updateRates(true):renderChart());
  let previousTheme=theme();
  function syncTheme() {
    if(previousTheme===theme()) return;
    previousTheme=theme();
    if(moduleState==='failed') renderBoard();
    disposers.get('chartWidget')?.();
    $('chartWidget').replaceChildren();
    loadedViews.delete('explore');
    renderActiveView();
  }
  window.GreglePreferences?.subscribe(syncTheme);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change',syncTheme);
  $('themeToggle').addEventListener('click',syncTheme);
  $('financeViews').setAttribute('role','tablist');
  tabs.forEach((tab,index)=>{
    const view=tab.dataset.financeView;
    tab.setAttribute('role','tab'); tab.setAttribute('aria-controls',view);
    $(view).setAttribute('role','tabpanel'); $(view).setAttribute('aria-labelledby',tab.id); $(view).tabIndex=0;
    tab.addEventListener('click',event=>{
      if(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault(); showView(view);
    });
    tab.addEventListener('keydown',event=>{
      let next;
      if(event.key==='ArrowRight') next=(index+1)%tabs.length;
      else if(event.key==='ArrowLeft') next=(index+tabs.length-1)%tabs.length;
      else if(event.key==='Home') next=0;
      else if(event.key==='End') next=tabs.length-1;
      else if(event.key===' ') next=index;
      else return;
      event.preventDefault(); showView(tabs[next].dataset.financeView); tabs[next].focus();
    });
  });
  window.addEventListener('hashchange',()=>showView(location.hash.slice(1),false));
  window.addEventListener('online',()=>{
    if(moduleState==='failed') moduleState='idle';
    if(activeView==='markets') renderBoard();
    else loadedViews.delete('markets');
    updateRates(true);
  });
  window.addEventListener('offline',()=>{
    if(activeView==='markets') renderBoard();
    refreshDisplay();
  });
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden) updateRates(); });
  window.setInterval?.(()=>{ if(!document.hidden) updateRates(); },30*60000);
  validatePair();
  const initialView=location.hash.slice(1);
  showView(views.includes(initialView) ? initialView : params.has('symbol') || params.has('tvwidgetsymbol') ? 'explore' : 'markets',false);
  refreshDisplay();
  if(window.fetch) updateRates();
  if(location.hostname==='finance.gregle.uk' && window.navigator?.serviceWorker) {
    window.navigator.serviceWorker.register('/finance-sw.js').catch(()=>{});
  }
})();
