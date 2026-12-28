// Keep each provider's dates, units and cache independent. Each observation
// stores units of the provider's base per one unit of another currency.
(function(root) {
  'use strict';
  const codes=root.GregleFinance.currencies.map(([code])=>code);
  const canada=['USD','CAD','GBP','EUR','JPY','CHF','AUD','NZD','NOK','SEK'];
  const europe=['EUR','GBP','CHF','NOK','SEK','DKK','ISK','PLN','CZK','HUF','RON'];
  const day=86400000;
  const iso=t=>new Date(t).toISOString().slice(0,10);
  const pair=symbol=>{
    const match=/^FX_IDC:([A-Z]{3})([A-Z]{3})$/.exec(symbol);
    return match && match[1]!==match[2] && match.slice(1).every(c=>codes.includes(c)) ? match.slice(1) : null;
  };
  function source(base,quote) {
    return [base,quote].every(c=>europe.includes(c)) || ![base,quote].every(c=>canada.includes(c)) ? 'ECB' : 'BOC';
  }
  function history(rows,base,quote) {
    return rows.filter(r=>r[base]>0 && r[quote]>0).map(r=>({date:r.date,value:r[base]/r[quote]}));
  }
  function lastMonths(points,n) {
    if(!points.length) return [];
    const end=new Date(points.at(-1).date);
    const start=new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()-n,1));
    start.setUTCDate(Math.min(end.getUTCDate(),new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0)).getUTCDate()));
    return points.filter(p=>p.date>=iso(start));
  }
  function feed(provider,base,universe) {
    const key='gregle-finance-'+provider.toLowerCase()+'-v1';
    const quotes=universe.filter(c=>c!==base);
    function clean(rows,now=Date.now()) {
      const table=new Map();
      if(!Array.isArray(rows)) return [];
      const today=iso(now), first=iso(now-380*day);
      for(const row of rows) {
        const date=row?.date;
        if(!/^\d{4}-\d\d-\d\d$/.test(date)||date<first||date>today||!Number.isFinite(Date.parse(date))||iso(date)!==date) continue;
        const values={date,[base]:1};
        for(const c of quotes) if(Number.isFinite(row[c]) && row[c]>0) values[c]=row[c];
        if(Object.keys(values).length>2) table.set(date,values);
      }
      return [...table.values()].sort((a,b)=>a.date.localeCompare(b.date));
    }
    function parse(data,now) {
      if(provider==='BOC' && Array.isArray(data?.observations)) {
        return clean(data.observations.map(row=>({
          date:row.d,...Object.fromEntries(quotes.map(c=>[c,Number(row['FX'+c+'CAD']?.v)]))
        })),now);
      }
      // The compact ECB time series uses one object per publication date.
      if(provider==='ECB' && data?.base===base && data.rates) {
        return clean(Object.entries(data.rates).map(([date,row])=>({
          date,...Object.fromEntries(quotes.map(c=>[c,1/Number(row?.[c])]))
        })),now);
      }
      const days=new Map();
      if(Array.isArray(data)) for(const row of data) {
        if(row?.base!==base||!quotes.includes(row.quote)||!(Number(row.rate)>0)) continue;
        if(!days.has(row.date)) days.set(row.date,{date:row.date});
        days.get(row.date)[row.quote]=1/row.rate;
      }
      return clean([...days.values()],now);
    }
    function cache() {
      try {
        const data=JSON.parse(localStorage.getItem(key));
        const rows=clean(data?.rows);
        if(rows.length && Number.isFinite(data.time) && data.time<=Date.now()) return {rows,time:data.time};
      } catch {}
      return {rows:[],time:0};
    }
    async function refresh(previous,request=root.fetch.bind(root)) {
      const from=iso(Date.now()-375*day);
      const sources=['https://api.frankfurter.dev/v2/rates?providers='+provider+'&base='+base+'&quotes='+quotes.join(',')+'&from='+from];
      if(provider==='BOC') {
        const series=quotes.map(c=>'FX'+c+'CAD').join(',');
        sources.push('https://www.bankofcanada.ca/valet/observations/'+series+'/json?start_date='+from);
      } else {
        sources.push('https://api.frankfurter.dev/v1/'+from+'..?symbols='+quotes.join(','));
      }
      for(const url of sources) {
        const controller=new AbortController();
        const timer=setTimeout(()=>controller.abort(),16000);
        try {
          const response=await request(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
          if(!response.ok) continue;
          const incoming=parse(await response.json());
          if(incoming.length<2 || !quotes.every(c=>incoming.some(row=>row[c])) ||
             previous.rows.at(-1)?.date>incoming.at(-1).date) continue;
          const merged=new Map(previous.rows.map(row=>[row.date,row]));
          for(const row of incoming) merged.set(row.date,{...merged.get(row.date),...row});
          const data={rows:clean([...merged.values()]),time:Date.now()};
          try { localStorage.setItem(key,JSON.stringify(data)); } catch {}
          return data;
        } catch {} finally { clearTimeout(timer); }
      }
      throw new Error('Daily exchange rates unavailable');
    }
    return {clean,parse,cache,refresh};
  }
  const feeds={BOC:feed('BOC','CAD',canada),ECB:feed('ECB','EUR',codes)};
  root.GregleRates={pair,history,lastMonths,source,feeds};
})(globalThis);
