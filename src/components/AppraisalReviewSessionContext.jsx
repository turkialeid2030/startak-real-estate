import React,{createContext,useContext,useCallback,useMemo,useReducer} from 'react';
const {evaluateBoundReview}=require('../market/appraisal-study-binding');
// In-memory research linkage only. Never store private documents, titles or approvals
// in ambient browser globals or canonical Saved Deal records.
const Context=createContext(null);
function invalidateMismatched(subject,link){
 if(link&&!link.invalidated&&evaluateBoundReview({subject,link}).status==='STALE_OR_UNMATCHED_LINK')
  return Object.freeze({...link,invalidated:true});
 return link;
}
function reducer(state,action){
 switch(action.type){
  case 'subject':{
   const subject=typeof action.value==='function'?action.value(state.subject):action.value;
   return {subject,link:invalidateMismatched(subject,state.link)};
  }
  case 'link':{
   const link=typeof action.value==='function'?action.value(state.link):action.value;
   return {...state,link:invalidateMismatched(state.subject,link)};
  }
  case 'invalidate':return {...state,link:state.link?Object.freeze({...state.link,invalidated:true}):null};
  default:return state;
 }
}
export function AppraisalReviewSessionProvider({children}){
 const [{subject,link},dispatch]=useReducer(reducer,{subject:null,link:null});
 // Invalidation occurs in the same state transition, including batched
 // A -> B -> A changes. An effect after rendering can miss the intermediate B.
 const setSubject=useCallback(value=>dispatch({type:'subject',value}),[]);
 const setLink=useCallback(value=>dispatch({type:'link',value}),[]);
 const clearLink=useCallback(()=>dispatch({type:'link',value:null}),[]);
 const invalidateLink=useCallback(()=>dispatch({type:'invalidate'}),[]);
 const value=useMemo(()=>({subject,link,setSubject,setLink,clearLink,invalidateLink}),[subject,link,setSubject,setLink,clearLink,invalidateLink]);
 return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useAppraisalReviewSession(){
 const context=useContext(Context);
 if(!context)throw Error('APPRAISAL_REVIEW_CONTEXT_REQUIRED');
 return context;
}
