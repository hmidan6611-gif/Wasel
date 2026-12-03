// صفحة HTML صغيرة فيها خريطة OpenStreetMap (Leaflet) — تنعرض بـ iframe على الويب و WebView على الجوال
export type MapMarker = { lat: number; lng: number; title: string; sub?: string; color: string; emoji?: string };

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function leafletHtml(markers: MapMarker[], center = { lat: 29.35, lng: 48.01 }, zoom = 11) {
  const data = JSON.stringify(markers.map((m) => ({ ...m, title: esc(m.title), sub: m.sub ? esc(m.sub) : "" }))).replace(/</g, "\\u003c");
  return `<!DOCTYPE html><html dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" onerror="this.href='https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css'">
<style>html,body,#m{height:100%;margin:0;font-family:system-ui,sans-serif}
.pin{width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35);font-size:15px}</style>
</head><body><div id="m"></div><script>
// نحمّل Leaflet من unpkg، ولو فشل نجرب jsdelivr، ولو فشل الاثنين نعرض رسالة
function load(srcs){
  if(!srcs.length){document.getElementById('m').innerHTML='<p style="padding:20px;text-align:center;color:#64748B">ما قدرنا نحمّل الخريطة</p>';return;}
  var sc=document.createElement('script');sc.src=srcs[0];sc.onload=draw;sc.onerror=function(){load(srcs.slice(1));};
  document.head.appendChild(sc);
}
load(['https://unpkg.com/leaflet@1.9.4/dist/leaflet.js','https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js']);
function draw(){
var markers=${data};
var map=L.map('m',{zoomControl:true}).setView([${center.lat},${center.lng}],${zoom});
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map);
var b=[];
markers.forEach(function(m){
  var icon=L.divIcon({className:'',html:'<div class="pin" style="background:'+m.color+'">'+(m.emoji||'')+'</div>',iconSize:[30,30],iconAnchor:[15,15]});
  L.marker([m.lat,m.lng],{icon:icon}).addTo(map).bindPopup('<b>'+m.title+'</b>'+(m.sub?'<br>'+m.sub:''));
  b.push([m.lat,m.lng]);
});
if(b.length>1)map.fitBounds(b,{padding:[30,30],maxZoom:15});else if(b.length===1)map.setView(b[0],14);
}
</script></body></html>`;
}
