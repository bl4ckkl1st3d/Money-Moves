import { useState } from 'react'
import { Calculator, ChevronDown, FileUp, LogOut } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import useAuth from '../hooks/useAuth.js'
import useData from '../hooks/useData.js'
import { useNavigate } from 'react-router-dom'

function Avatar({ user }) {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-label font-extrabold">
      {user?.photoURL ? (
        <img src={user.photoURL} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />
      ) : (
        (user?.displayName?.[0] ?? '?').toUpperCase()
      )}
    </span>
  )
}

export default function AccountMenu() {
  const { user, signOut } = useAuth()
  const { recalculate } = useData()
  const [menuOpen, setMenuOpen] = useState(false)
  const navigate = useNavigate()

  const recalc = () => {
    setMenuOpen(false)
    const pending = recalculate()
    toast.promise(pending, {
      loading: 'Recalculating balances…',
      success: (r) => `Balances rebuilt from ${r.records} records`,
      error: (err) => `Couldn't recalculate: ${err.message}`,
    })
  }

  const item = 'h-10 w-full justify-start px-2 text-body'

  return (
    <Popover open={menuOpen} onOpenChange={setMenuOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex h-10 max-w-64 items-center gap-2 rounded-md px-2 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Account menu"
        >
          <Avatar user={user} />
          <span className="hidden truncate font-semibold lg:inline">{user?.displayName ?? 'Account'}</span>
          <ChevronDown className="hidden size-4 shrink-0 text-muted-foreground lg:inline" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-2">
        <div className="px-2 py-2">
          <p className="truncate font-semibold">{user?.displayName ?? 'Signed in'}</p>
          {user?.email && <p className="truncate text-label tracking-normal text-muted-foreground">{user.email}</p>}
        </div>
        <Button variant="ghost" className={item} onClick={() => { setMenuOpen(false); navigate('/imports') }}>
          <FileUp className="size-4" />
          Imports & backup
        </Button>
        <Button variant="ghost" className={item} onClick={recalc}>
          <Calculator className="size-4" />
          Recalculate balances
        </Button>
        <Button variant="ghost" className={item} onClick={() => signOut()}>
          <LogOut className="size-4" />
          Sign out
        </Button>
      </PopoverContent>
    </Popover>
  )
}
