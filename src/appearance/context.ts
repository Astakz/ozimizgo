import {createContext,useContext} from 'react';
import {original,type Revision} from './model';
export const StyleContext = createContext<{
  live?: Revision; error?: Error; refresh:()=>void;
  quiet:boolean; setQuiet:(quiet:boolean)=>void;
}>({refresh:()=>{}, quiet:false, setQuiet:()=>{}});
export const useStyle = () => useContext(StyleContext);
export const useAppearance = () => useStyle().live?.settings ?? original;
