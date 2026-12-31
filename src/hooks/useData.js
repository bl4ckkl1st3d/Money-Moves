import { useContext } from 'react'
import { DataContext } from '../context/data-context.js'

export default function useData() {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used inside <DataProvider>')
  return ctx
}
