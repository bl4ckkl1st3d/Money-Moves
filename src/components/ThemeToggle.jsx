import { Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import useTheme from '../hooks/useTheme.js'

export default function ThemeToggle() {
  const [theme, toggle] = useTheme()
  const next = theme === 'dark' ? 'light' : 'dark'

  return (
    <Button variant="ghost" size="icon-lg" onClick={toggle} aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`}>
      {theme === 'dark' ? <Sun className="size-6" /> : <Moon className="size-6" />}
    </Button>
  )
}
