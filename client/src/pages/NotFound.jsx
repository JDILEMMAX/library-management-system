import { useNavigate } from 'react-router-dom'
import { Compass } from 'lucide-react'
import StateMessage from '../components/StateMessage'

export default function NotFound() {
  const navigate = useNavigate()

  return (
    <StateMessage
      tone="empty"
      icon={Compass}
      title="This page is not on our shelves"
      description="The address you followed does not match anything in the library."
      actions={[{ label: 'Back to the catalog', onClick: () => navigate('/'), primary: true }]}
    />
  )
}
