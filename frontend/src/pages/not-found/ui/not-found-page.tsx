import { Link, useNavigate } from 'react-router';
import { Button } from '@/shared/ui/button';
import { ArrowLeft, House } from '@/shared/ui/icons';
import { MessageScreen } from '@/shared/ui/message-screen';

export function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <MessageScreen
      code="404"
      title="Страница не найдена"
      text="По этому адресу ничего нет. Возможно, ссылка устарела или объект удалили."
      actions={
        <>
          <Button asChild>
            <Link to="/">
              <House />
              На главную
            </Link>
          </Button>
          <Button variant="outline" onClick={() => navigate(-1)}>
            <ArrowLeft />
            Назад
          </Button>
        </>
      }
    />
  );
}
