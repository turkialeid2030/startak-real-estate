import React,{createContext,useCallback,useContext,useMemo,useRef,useState,useLayoutEffect} from 'react';

// Deliberately local React state: no global variable, URL query, server upload,
// background sync or evidence authorization. Case linking only scopes drafts.
const CaseContext=createContext(null);
export function PersonalCaseSessionProvider({children}){
 // One session generation binds both case and shared metadata. The ref is
 // advanced synchronously by commands, so an old render cannot publish after
 // switching away and back to the same case (including batched updates).
 const [session,setSession]=useState(()=>({generation:0,linkedCase:null,researchScope:null}));
 const current=useRef(session),alive=useRef(true);
 useLayoutEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const setLinkedCase=useCallback((value)=>{
  if(!alive.current)return;
  const next=value&&typeof value.caseId==='string'&&value.caseId.trim()
   ?Object.freeze({caseId:value.caseId.trim().slice(0,160),name:String(value.name||'').slice(0,200),
      mode:value.mode==='land'?'land':'building'})
   :null;
  const updated={generation:current.current.generation+1,linkedCase:next,researchScope:null};
  current.current=updated;setSession(updated);
 },[]);
 const {generation,linkedCase,researchScope}=session;
 // Only the current generation may share common research metadata.
 const publishResearchScope=useCallback(({caseId,marketScopeRef,asOfDate}={})=>{
  const active=current.current;
  if(!alive.current||active.generation!==generation||!active.linkedCase||caseId!==active.linkedCase.caseId||typeof marketScopeRef!=='string'||!marketScopeRef.trim()||marketScopeRef.length>160||typeof asOfDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(asOfDate)||!Number.isFinite(Date.parse(asOfDate))||new Date(asOfDate+'T00:00:00Z').toISOString().slice(0,10)!==asOfDate)return false;
  const updated={...active,researchScope:Object.freeze({caseId,marketScopeRef:marketScopeRef.trim(),asOfDate})};
  current.current=updated;setSession(updated);
  return true;
 },[generation]);
 const v=useMemo(()=>({linkedCase,setLinkedCase,researchScope,publishResearchScope}),[linkedCase,setLinkedCase,researchScope,publishResearchScope]);
 return <CaseContext.Provider value={v}>{children}</CaseContext.Provider>;
}
export function usePersonalCaseSession(){
 const context=useContext(CaseContext);
 if(!context)throw Error('PERSONAL_CASE_SESSION_PROVIDER_REQUIRED');
 return context;
}
