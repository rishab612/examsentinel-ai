import {useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {ArrowLeft,ClipboardCheck,ShieldCheck} from 'lucide-react'
import {AppContext,api,Session,Row,Field,Form,Theme,Toast,Brand,setCsrf,useData,useRoute,go} from './core'
import {Assignments,Attempt} from './runner'
import './style.css'
import './portal.css'
import './phone.css'

function Review({id}:{id:string}){
 const query=useData<Row>('practice-review/'+id)
 if(!query.data)return query.wait
 return <section className="stack">
 <a href="#/app/assigned" className="row"><ArrowLeft size={17}/> My exams</a>
 <h1>Review your answers</h1>
 <p>Compare each response with its two marking criteria. Written responses are for self-review and have no automatic score.</p>
 {query.data.questions.map((q:Row,i:number)=><details key={q.id} className="panel">
 <summary><strong>{i+1}. {q.topic}</strong> · {q.answer.trim()?'Answered':'Blank'}</summary>
 <div className="stack"><h3>{q.prompt}</h3><p className="prompt">{q.answer||'No answer submitted'}</p><div className="notice">{q.explanation}</div></div>
 </details>)}</section>
}

function MobilePractice(){
 const [me,set]=useState<Session|null>(null), [ready,wait]=useState(false)
 const [theme,toggle]=useState(localStorage.theme==='dark')
 const [page,id]=useRoute()
 const [code]=useState(()=>page==='join'?id:'')
 function enter(session:Session){setCsrf(session.csrf);set(session)}
 useEffect(()=>{
  if(page==='join')history.replaceState(null,"",location.pathname)
  api('me').then(s=>{if(s.user)enter(s)}).catch(()=>{}).finally(()=>wait(true))
 },[])
 useEffect(()=>{document.documentElement.classList.toggle('dark',theme);localStorage.theme=theme?'dark':'light'},[theme])
 return <AppContext.Provider value={{me,set,theme,toggle:()=>toggle(!theme)}}>
 {me&&page==='attempt'?<Attempt key={id} id={id}/>:
 <main className="practice-page">
 <div className="line"><Brand home="app/assigned"/><Theme/></div>
 <section className="stack practice-content">
 {!ready?<div className="skeleton"/>:!me?
 <Form className="panel" button="Open practice exam" submit={async b=>{const s=await api('join',{code:b.code.trim().toUpperCase()});enter(s);go('app/assigned')}}>
 <div className="bigicon"><ShieldCheck/></div>
 <h1>Manual testing practice</h1>
 <p>50 scenarios · 150 minutes · Basic monitoring</p>
 <Field label="One-time practice code" name="code" autoComplete="off" defaultValue={code} minLength={10} maxLength={10} autoCapitalize="characters" spellCheck={false}/>
 <small>Use the code from your computer. This temporary Wi-Fi session uses HTTP. Use test answers only. Never enter your account password or personal information.</small>
 </Form>:page==='practice-review'?<Review id={id}/>:<>
 <div className="row"><ClipboardCheck/><h1>My exams</h1></div>
 <Assignments/>
 <small>Practice only. Keep your computer on and stay on the same Wi-Fi. Your answers and self-review are available only during this temporary session.</small>
 </>}
 </section>
 </main>}
 <Toast/></AppContext.Provider>
}
createRoot(document.getElementById('root')!).render(<MobilePractice/>)
