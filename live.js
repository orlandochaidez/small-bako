/* Small Bako live local conditions. Model-based weather and air-quality estimates.
 * Providers: Open-Meteo weather API; Open-Meteo Air Quality / CAMS ensemble.
 * Non-commercial public API use; attribution is shown in the live panel.
 * No Google key, no proxy, and no claims of measured street-level conditions. */
(()=>{
'use strict';
const root=document.getElementById('bakoLive');
if(!root)return;
const el=id=>document.getElementById(id);
const latitude=35.3733,longitude=-119.0187,zone='America/Los_Angeles';
const weatherEndpoint=new URL('https://api.open-meteo.com/v1/forecast');
const airEndpoint=new URL('https://air-quality-api.open-meteo.com/v1/air-quality');
const base={latitude:String(latitude),longitude:String(longitude),timezone:zone};
for(const [k,v] of Object.entries(base)){weatherEndpoint.searchParams.set(k,v);airEndpoint.searchParams.set(k,v);}
weatherEndpoint.searchParams.set('current','temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_direction_10m,cloud_cover,precipitation,rain,showers,snowfall,weather_code,is_day');
weatherEndpoint.searchParams.set('daily','temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max');
weatherEndpoint.searchParams.set('temperature_unit','fahrenheit');
weatherEndpoint.searchParams.set('wind_speed_unit','mph');
weatherEndpoint.searchParams.set('forecast_days','1');
airEndpoint.searchParams.set('current','us_aqi');
airEndpoint.searchParams.set('forecast_days','1');
const signal=el('liveSignal'),refresh=el('liveRefresh');
let lastWeather=0,lastAir=0,inFlight=false;
const round=v=>Number.isFinite(v)?Math.round(v):null;
const show=(id,value)=>{const e=el(id);if(e)e.textContent=value;};
function localClock(){
 const formatter=new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'short',hour:'numeric',minute:'2-digit'});
 show('liveClock',formatter.format(new Date())+' PT');
}
function clockTime(time){
 if(typeof time!=='string'||!time.includes('T'))return '—';
 const parts=time.slice(11,16).split(':').map(Number);
 if(!Number.isInteger(parts[0])||!Number.isInteger(parts[1]))return '—';
 return String(parts[0]%12||12)+':'+String(parts[1]).padStart(2,'0')+' '+(parts[0]>=12?'PM':'AM');
}
function weatherDescription(code,day){
 if(code===0)return [day?'☀️':'🌙','Clear'];
 if(code===1)return [day?'🌤️':'🌙','Mostly clear'];
 if(code===2)return ['⛅','Partly cloudy'];
 if(code===3)return ['☁️','Overcast'];
 if(code===45||code===48)return ['🌫️','Foggy'];
 if(code>=51&&code<=57)return ['🌦️','Drizzle'];
 if(code>=61&&code<=67)return ['🌧️','Rain'];
 if(code>=71&&code<=77)return ['🌨️','Snow'];
 if(code>=80&&code<=82)return ['🌦️','Rain showers'];
 if(code>=85&&code<=86)return ['🌨️','Snow showers'];
 if(code>=95)return ['⛈️','Thunderstorms'];
 return ['🌤️','Weather conditions'];
}
function aqiDescription(n){
 if(n<=50)return 'Good';
 if(n<=100)return 'Moderate';
 if(n<=150)return 'Sensitive groups';
 if(n<=200)return 'Unhealthy';
 if(n<=300)return 'Very unhealthy';
 return 'Hazardous';
}
async function loadJson(url){
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),13000);
 try{
  const res=await fetch(url.toString(),{cache:'no-store',signal:controller.signal});
  if(!res.ok)throw Error('HTTP '+res.status);
  return await res.json();
 }finally{clearTimeout(timeout);}
}
async function getWeather(){
 const data=await loadJson(weatherEndpoint),c=data.current,d=data.daily;
 if(!c||!Number.isFinite(c.temperature_2m))throw Error('Missing weather values');
 const day=c.is_day===1;
 if(typeof d?.sunrise?.[0]==='string'&&typeof d?.sunset?.[0]==='string'){
  window.smallBakoSunTimes={
   date:String(d.time?.[0]||c.time?.slice(0,10)||''),
   sunrise:d.sunrise[0],sunset:d.sunset[0],
   source:'Open-Meteo sunrise/sunset estimate',refreshedAt:Date.now()
  };
  window.dispatchEvent(new Event('small-bako-sun-changed'));
 }
 const [icon,description]=weatherDescription(c.weather_code,day);
 show('weatherIcon',icon);
 show('weatherTemp',String(round(c.temperature_2m))+'°');
 show('weatherDescription',description);
 show('weatherFeels',Number.isFinite(c.apparent_temperature)?round(c.apparent_temperature)+'°F':'—');
 show('weatherWind',Number.isFinite(c.wind_speed_10m)?round(c.wind_speed_10m)+' mph':'—');
 show('weatherHumidity',Number.isFinite(c.relative_humidity_2m)?round(c.relative_humidity_2m)+'%':'—');
 show('weatherHighLow',d&&Number.isFinite(d.temperature_2m_max?.[0])&&Number.isFinite(d.temperature_2m_min?.[0])?
  round(d.temperature_2m_max[0])+'° / '+round(d.temperature_2m_min[0])+'°':'—');
 show('weatherSun',d?(day?'Sunset ':'Sunrise ')+clockTime(day?d.sunset?.[0]:d.sunrise?.[0]):'—');
 show('weatherRainChance',d&&Number.isFinite(d.precipitation_probability_max?.[0])?round(d.precipitation_probability_max[0])+'%':'—');
 show('weatherUpdated','Model time '+clockTime(c.time)+' PT · auto-refresh ~10 min');
 root.dataset.day=day?'true':'false';
 const weatherFx={
  code:Number(c.weather_code)||0, cloudCover:Number(c.cloud_cover)||0,
  precipitation:Number(c.precipitation)||0,rain:Number(c.rain)||0,
  showers:Number(c.showers)||0,snowfall:Number(c.snowfall)||0,
  windSpeed:Number(c.wind_speed_10m)||0,windDirection:Number(c.wind_direction_10m)||0,
  isDay:day,updatedAt:c.time,source:'Open-Meteo model estimate'
 };
 window.smallBakoWeather=weatherFx;
 window.dispatchEvent(new CustomEvent('small-bako-weather-changed',{detail:weatherFx}));
 signal.textContent='● LIVE DATA';
 signal.classList.remove('offline');
 lastWeather=Date.now();
}
async function getAir(){
 const data=await loadJson(airEndpoint),n=round(data.current?.us_aqi);
 if(n===null||n<0)throw Error('Missing AQI values');
 show('airQuality',String(n)+' · '+aqiDescription(n));
 lastAir=Date.now();
}
async function refreshAll(){
 if(inFlight||document.hidden)return;
 inFlight=true;refresh.disabled=true;refresh.setAttribute('aria-busy','true');
 try{
  const results=await Promise.allSettled([getWeather(),getAir()]);
  if(results[0].status==='rejected'){
   if(!lastWeather){
    show('weatherDescription','Weather temporarily unavailable');
    show('weatherUpdated','Could not load forecast · press ↻ to retry');
    signal.textContent='● OFFLINE';
    signal.classList.add('offline');
   }else{
    show('weatherUpdated','Last weather update · retry using ↻');
    signal.textContent='● STALE WEATHER';
    signal.classList.add('offline');
   }
   console.warn('Small Bako weather error:',results[0].reason);
  }
  if(results[1].status==='rejected'){
   if(!lastAir)show('airQuality','Unavailable');
   console.warn('Small Bako air quality error:',results[1].reason);
  }
 }finally{inFlight=false;refresh.disabled=false;refresh.removeAttribute('aria-busy');}
}
const collapse=el('liveCollapse');
collapse.addEventListener('click',()=>{
 const hidden=root.classList.toggle('collapsed');
 collapse.textContent=hidden?'+':'−';
 collapse.setAttribute('aria-expanded',String(!hidden));
 collapse.setAttribute('aria-label',hidden?'Expand live information':'Collapse live information');
 collapse.title=hidden?'Expand live information':'Collapse live information';
});
refresh.addEventListener('click',refreshAll);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(Date.now()-lastWeather>600000||Date.now()-lastAir>600000))refreshAll();});
localClock();
setInterval(localClock,30000);
setInterval(refreshAll,600000);
refreshAll();
})();